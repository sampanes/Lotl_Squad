"""Exercise the links and forms a person uses, with no access to the real shop."""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import urljoin, urlsplit

from lxml import html

from lotl import create_app


class ProductFlow(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app(dict(TESTING=True, TUNNEL=False, GOOGLE_ID='local-test',
                                   DATABASE=Path(tmp.name) / 'store.sqlite3',
                                   OWNER='admin', PREVIEW_ADMINS=''))

    def page(self, response):
        self.assertEqual(response.status_code, 200, response.request.path)
        return html.fromstring(response.get_data(as_text=True), base_url=response.request.url)

    def follow(self, client, scope, label):
        links = scope.xpath('.//a[normalize-space(.)=$text]', text=label)
        self.assertEqual(len(links), 1, label)
        target = urlsplit(urljoin(scope.base_url, links[0].get('href')))
        self.assertEqual(target.netloc, 'localhost')
        return self.page(client.get(target.geturl()))

    def submit(self, client, form, button=None):
        self.assertEqual(form.method.upper(), 'POST')
        fields = dict(form.form_values())
        if button:
            controls = form.xpath('.//button[normalize-space(.)=$text and not(@disabled)]',
                                  text=button)
            self.assertEqual(len(controls), 1, button)
            if controls[0].get('name'):
                fields[controls[0].get('name')] = controls[0].get('value')
        action = form.action or form.base_url
        self.assertEqual(urlsplit(action).netloc, 'localhost')
        result = client.post(action, data=fields, follow_redirects=True)
        self.assertEqual([r.status_code for r in result.history], [303])
        return self.page(result)

    def login(self, role):
        client = self.app.test_client()
        page = self.page(client.get('/account'))
        claims = dict(sub=role, email=role+'@example.org', email_verified=True,
                      nonce=page.get_element_by_id('g_id_onload').get('data-nonce'))
        form = page.forms[0]
        form.fields['credential'] = 'test-only'
        with patch('identity.id_token.verify_oauth2_token', return_value=claims):
            return client, self.submit(client, form)

    def test_product_lifecycle(self):
        admin, profile = self.login('admin')
        buyer, private = self.login('customer')
        self.assertNotIn('Manage products', private.text_content())
        products = self.follow(admin, profile, 'Manage products →')
        editor = self.follow(admin, products, '+ Add product')
        form = editor.forms[0]
        self.assertEqual(form.fields['status'], 'draft')
        title = 'Test listing & supplies'
        form.fields['name'] = title
        form.fields['description'] = 'Temporary listing'
        form.fields['photo'] = 'coyote_eye'
        form.fields['price'] = '19.95'
        products = self.submit(admin, form, 'Save product')
        self.assertNotIn(title, self.follow(admin, products, 'View shop →').text_content())
        self.assertNotIn(title, self.follow(buyer, private, 'Shop').text_content())

        editor = self.follow(admin, products, title)
        self.assertEqual(buyer.get(editor.base_url).status_code, 403)
        form = editor.forms[0]
        self.assertEqual(form.fields['description'], 'Temporary listing')
        self.assertEqual(form.fields['photo'], 'coyote_eye')
        self.assertEqual(form.fields['price'], '19.95')
        form.fields['status'] = 'available'
        form.fields['payment'] = 'https://buy.stripe.com/test_placeholder'
        products = self.submit(admin, form, 'Save product')
        shop = self.follow(buyer, private, 'Shop')
        card, = shop.xpath('//article[.//h3[.=$name]]', name=title)
        self.assertIn('$19.95 USD', card.text_content())
        self.assertEqual(card.xpath('.//img/@src'), ['/static/web/coyote_eye.webp'])
        self.assertIn(form.fields['payment'], card.xpath('.//a/@href'))
        confirm = self.follow(buyer, card, '♡ Save to profile')
        saved = self.submit(buyer, confirm.forms[0], 'Save')
        self.assertIn(title, saved.text_content())
        self.assertNotIn(title, self.page(admin.get(profile.base_url)).text_content())

        for status in ('sold', 'archive', 'draft'):
            with self.subTest(status=status):
                form = self.follow(admin, products, title).forms[0]
                form.fields['status'] = status
                products = self.submit(admin, form, 'Save product')
                shop = self.follow(buyer, private, 'Shop')
                self.assertFalse(shop.xpath('//a[starts-with(@href,"https://buy.stripe.com/")]'))
                self.assertEqual(title in shop.text_content(), status != 'draft')
                saved = self.page(buyer.get(private.base_url))
                self.assertEqual(title in saved.text_content(), status != 'draft')
                if status == 'sold':
                    removed = self.submit(buyer, saved.forms[0], 'Remove')
                    self.assertNotIn(title, removed.text_content())
                    confirm = self.follow(buyer, shop.xpath('//article[.//h3[.=$name]]', name=title)[0],
                                          '♡ Save to profile')
                    self.submit(buyer, confirm.forms[0], 'Save')
