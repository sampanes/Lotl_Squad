import json
import unittest
from base64 import b64encode
from hashlib import sha256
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

    def test_embryo_viewer_security_and_address_move(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            first = '{"imports":{}}'
            second = 'console.log("embryo");'
            built = root / 'embryo-built.html'
            built.write_text(f'<h1>Experimental</h1><script type="importmap">{first}</script>'
                             f'<script type="module">{second}</script>', encoding='utf-8')
            app = create_app(dict(TESTING=True, LIMITS=False, DATABASE=root / 'test.sqlite3',
                                  EMBRYO_FILE=built, EMBRYO_PATH='/learn/embryo/'))
            client = app.test_client()
            result = client.get('/learn/embryo/')
            self.assertEqual(result.status_code, 200)
            csp = result.headers['Content-Security-Policy']
            for script in (first, second):
                digest = b64encode(sha256(script.encode()).digest()).decode()
                self.assertIn("'sha256-" + digest + "'", csp)
            self.assertIn('https://cdn.jsdelivr.net/npm/three@0.170.0/', csp)
            self.assertEqual(result.headers['X-Robots-Tag'], 'noindex')
            self.assertIn('public', result.headers['Cache-Control'])
            self.assertEqual(client.get('/lab/embryo/?preset=lucy&t=0.5').status_code, 308)
            self.assertEqual(client.get('/lab/embryo/?preset=lucy&t=0.5').location,
                             '/learn/embryo/?preset=lucy&t=0.5')
            self.assertNotIn('cdn.jsdelivr.net', client.get('/account').headers['Content-Security-Policy'])
            self.assertNotIn('sha256-', client.get('/').headers['Content-Security-Policy'])
            self.assertEqual(client.get('/lab/embryo/main.mjs').status_code, 404)

    def test_embryo_music_is_served(self):
        # Limits stay on: the file has to fit one visitor's static-file burst.
        with TemporaryDirectory() as folder:
            app = create_app(dict(TESTING=True, LIMITS=True, DATABASE=Path(folder) / 'test.sqlite3'))
            result = app.test_client().get('/static/audio/squad-up-lounge-loop.mp3')
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.mimetype, 'audio/mpeg')
            self.assertIn("connect-src 'self'", result.headers['Content-Security-Policy'])
            result.close()

    def test_missing_embryo_build_returns_404(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            app = create_app(dict(TESTING=True, LIMITS=False, DATABASE=root / 'test.sqlite3',
                                  EMBRYO_FILE=root / 'missing.html'))
            self.assertEqual(app.test_client().get('/lab/embryo/').status_code, 404)


if __name__ == '__main__':
    unittest.main()
