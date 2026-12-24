import json
import unittest
from html.parser import HTMLParser
from urllib.parse import urlsplit

from lotl import create_app
from tempfile import TemporaryDirectory
from pathlib import Path


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.references = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        self.references.extend(attrs[key] for key in ('href', 'src') if attrs.get(key))


class SiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.app = create_app(dict(TESTING=True, LIMITS=False, DATABASE=Path(directory.name) / 'test.sqlite3'))

    def test_pages_and_local_references(self):
        client = self.app.test_client()
        for path in ('/', '/index.html', '/care.html', '/gallery.html',
                     '/glossary.html', '/rent.html', '/shop.html'):
            with self.subTest(page=path):
                response = client.get(path)
                self.assertEqual(response.status_code, 200)
                page = Page()
                page.feed(response.get_data(as_text=True))
                for reference in page.references:
                    url = urlsplit(reference)
                    if url.scheme or url.netloc or not url.path:
                        continue
                    target = '/' + url.path.lstrip('./')
                    if target.startswith('/static/') or target.endswith('.html'):
                        result = client.get(target)
                        try:
                            self.assertEqual(result.status_code, 200, reference)
                            if url.fragment and not target.startswith('/static/'):
                                linked = Page()
                                linked.feed(result.get_data(as_text=True))
                                self.assertIn(url.fragment, linked.ids, reference)
                        finally:
                            result.close()

    def test_glossary_has_all_terms(self):
        source = Path(self.app.root_path) / 'glossary_items.json'
        terms = json.loads(source.read_text(encoding='utf-8'))
        page = self.app.test_client().get('/glossary.html').get_data(as_text=True)
        for term in terms:
            with self.subTest(term=term['word']):
                self.assertIn(term['word'], page)

    def test_draft_has_no_obvious_placeholder_or_stale_inventory(self):
        client = self.app.test_client()
        care = client.get('/care.html').get_data(as_text=True)
        shop = client.get('/shop.html').get_data(as_text=True)
        self.assertNotIn('TTTTT', care)
        self.assertNotIn('ppppp', care)
        self.assertIn('current availability', shop)
        self.assertNotIn('GFPs available', shop)


if __name__ == '__main__':
    unittest.main()
