import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from lotl import create_app
from guard import Budget
from store import db


class ShopTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.options = dict(DATABASE=Path(directory.name) / 'test.sqlite3', TESTING=True,
                            LIMITS=False, GOOGLE_ID='test-client', OWNER='owner', TUNNEL=False,
                            PREVIEW_ADMINS='')
        self.app = create_app(self.options)
        self.c = self.app.test_client()

    def post(self, path='/account', **data):
        with self.c.session_transaction() as s:
            data.setdefault('csrf', s.get('csrf', ''))
        return self.c.post(path, data=data)

    def sign_in(self, sub='customer', code=303, **overrides):
        page = self.c.get('/account')
        with self.c.session_transaction() as s:
            nonce = s['nonce']
        self.assertIn(nonce.encode(), page.data)
        claims = dict(sub=sub, email=sub+'@example.org', email_verified=True, nonce=nonce)
        claims.update(overrides)
        with patch('identity.id_token.verify_oauth2_token', return_value=claims) as verify:
            result = self.post('/login', credential='token')
            self.assertEqual(result.status_code, code)
            self.assertEqual(verify.call_args.kwargs['audience'], 'test-client')
        if code == 303:
            self.assertEqual(self.c.get('/account').status_code, 200)

    def test_identity_requirements_and_csrf(self):
        self.sign_in(code=403, nonce='unrelated')
        self.sign_in(code=403, email_verified=False)
        self.c.get('/account')
        self.assertEqual(self.post('/login', credential='bad', csrf='bad').status_code, 403)
        with patch('identity.id_token.verify_oauth2_token', side_effect=ValueError):
            self.assertEqual(self.post('/login', credential='bad').status_code, 403)
        with patch('identity.id_token.verify_oauth2_token') as verify:
            self.assertEqual(self.post('/login', credential='bad').status_code, 403)
            verify.assert_not_called()

    def test_private_profile_and_deletion(self):
        self.sign_in()
        self.assertEqual(self.post(action='name', name='Alex <b>private</b>').status_code, 303)
        self.assertEqual(self.post(action='save', product=1).status_code, 303)
        self.assertEqual(self.post(action='save', product=1).status_code, 303)
        self.assertEqual(self.post(action='save', product=99999).status_code, 404)
        result = self.c.get('/account')
        self.assertIn(b'Alex &lt;b&gt;', result.data)
        self.assertIn(b'Melanoid', result.data)
        self.assertIn('no-store', result.headers['Cache-Control'])
        self.assertNotIn(b'Alex', self.c.get('/shop.html').data)
        self.assertEqual(self.post(action='logout').status_code, 303)
        self.sign_in('second')
        self.assertNotIn(b'Alex', self.c.get('/account').data)
        self.assertNotIn(b'Melanoid', self.c.get('/account').data)
        self.post(action='remove', product=1, sub='customer')
        self.post(action='logout')
        self.sign_in()
        self.assertIn(b'Melanoid', self.c.get('/account').data)
        self.assertIn(b'Alex', self.c.get('/account').data)
        self.assertEqual(self.post(action='delete', confirm='no').status_code, 400)
        self.assertEqual(self.post(action='delete', confirm='DELETE').status_code, 303)
        with self.app.app_context():
            self.assertEqual(db().execute('SELECT count(*) FROM favorites').fetchone()[0], 0)
            self.assertEqual(db().execute('SELECT sub FROM users').fetchone()[0], 'second')

    def test_logout_revokes_cookie_and_csrf_required(self):
        self.sign_in()
        key = self.app.config['SESSION_COOKIE_NAME']
        copied = self.c.get_cookie(key).value
        self.assertEqual(self.c.post('/account', data={'action':'logout'}).status_code, 403)
        self.assertEqual(self.post(action='logout').status_code, 303)
        self.c.set_cookie(key, copied)
        self.assertNotIn(b'customer@example.org', self.c.get('/account').data)

    def test_owner_only(self):
        self.assertEqual(self.c.get('/manage').status_code, 403)
        self.sign_in()
        self.assertEqual(self.c.get('/manage/product/1').status_code, 403)
        self.assertEqual(self.post('/manage/product/1', status='sold', sub='owner').status_code, 403)
        self.assertEqual(self.post('/manage/product', status='sold').status_code, 403)

    def test_two_preview_admins_and_revocation(self):
        self.options.update(OWNER='', PREVIEW_ADMINS='first@gmail.com\r\nsecond@gmail.com\n')
        self.app = create_app(self.options)
        self.c = self.app.test_client()
        self.sign_in('wrong', code=403, email='first@gmail.com', email_verified=False)
        for sub in ('first', 'second'):
            self.sign_in(sub, email=sub+'@gmail.com')
            self.assertIn(b'Manage products', self.c.get('/account').data)
            self.assertEqual(self.c.get('/manage').status_code, 200)
            self.assertEqual(self.post('/manage/product', name='New item', status='draft',
                                       photo='coyote_eye').status_code, 303)
            self.post(action='logout')
        self.sign_in('other', email='first@gmail.com')
        self.assertEqual(self.c.get('/manage').status_code, 403)
        self.assertEqual(self.post('/manage/product', email='second@gmail.com').status_code, 403)
        self.app = create_app(self.options | dict(PREVIEW_ADMINS='second@gmail.com'))
        self.c = self.app.test_client()
        self.sign_in('first', email='first@gmail.com')
        self.assertEqual(self.c.get('/manage').status_code, 403)

    def test_tunnel_ignores_preview_grants_and_accepts_explicit_ids(self):
        self.app = create_app(self.options | dict(TUNNEL=True, OWNER='first, second',
                                                  SERVER_NAME='lotlsquad.com', PREFERRED_URL_SCHEME='https',
                                                  PREVIEW_ADMINS='other@gmail.com'))
        self.c = self.app.test_client()
        for sub in ('first', 'second', 'other'):
            self.sign_in(sub, email=sub+'@gmail.com')
            self.assertEqual(self.c.get('/manage').status_code, 403 if sub=='other' else 200)
            self.post(action='logout')

    def test_catalog_and_checkout_links(self):
        self.sign_in('owner')
        for path in ['/manage', '/manage/product', '/manage/product/1']:
            self.assertEqual(self.c.get(path).status_code, 200)
        fields = dict(name='Example', status='draft', photo='coyote_eye', price='23.45',
                      payment='https://buy.stripe.com/test_abcxyz')
        for invalid in [dict(price='1e2'), dict(payment='https://buy.stripe.com.evil.invalid/abcxyz'),
                        dict(price=''), dict(photo='../data'), dict(status='hacked')]:
            self.assertEqual(self.post('/manage/product', **(fields | invalid)).status_code, 400)
        self.assertEqual(self.post('/manage/product', **fields).status_code, 303)
        self.assertNotIn(b'Example', self.c.get('/shop.html').data)
        self.assertEqual(self.post(action='save', product=3).status_code, 404)
        fields.update(status='available', revision=1)
        self.assertEqual(self.post('/manage/product/3', **fields).status_code, 303)
        self.assertEqual(self.post('/manage/product/3', **fields).status_code, 409)
        page = self.c.get('/shop.html')
        self.assertIn(b'$23.45', page.data)
        self.assertIn(fields['payment'].encode(), page.data)
        self.assertEqual(self.c.get('/account?save=3').status_code, 200)
        fields.update(status='sold', revision=2)
        self.assertEqual(self.post('/manage/product/3', **fields).status_code, 303)
        self.assertNotIn(b'buy.stripe.com', self.c.get('/shop.html').data)
        self.assertIn(b'Example', create_app(self.options).test_client().get('/shop.html').data)

    def test_limits_cache_and_static_allowlist(self):
        for path in ['/static/images/tomato_touchup.jpg', '/static/images/image_compression_workflow.md',
                     '/static/../instance/preview.sqlite3', '/static/.env']:
            self.assertEqual(self.c.get(path).status_code, 404)
        page = self.c.get('/care.html')
        self.assertNotIn('Set-Cookie', page.headers)
        self.assertEqual(self.c.get('/care.html', headers={'If-None-Match':page.headers['ETag']}).status_code, 304)
        self.assertEqual(self.c.post('/account', data={'name':'a'*20000}).status_code, 413)
        self.assertEqual(self.c.post('/login', json={}).status_code, 415)
        self.assertEqual(self.c.get('/', headers={'Host':'example.org'}).status_code, 400)
        self.assertEqual(self.c.post('/account', data={'name':'a'}, headers={'Sec-Fetch-Site':'cross-site'}).status_code, 403)
        self.assertEqual(self.c.get('/account?save='+'9'*100).status_code, 404)
        self.assertIn("frame-ancestors 'none'", page.headers['Content-Security-Policy'])

    def test_tunnel_and_client_rate_limits(self):
        self.app.config.update(TUNNEL=True, LIMITS=True)
        ip = {'CF-Connecting-IP': '192.0.2.1'}
        with patch('guard.monotonic', return_value=1e12):
            for _ in range(80):
                self.assertEqual(self.c.get('/', headers=ip).status_code, 200)
            self.assertEqual(self.c.get('/', headers=ip).status_code, 429)
            self.assertEqual(self.c.get('/', headers={'CF-Connecting-IP':'192.0.2.2'}).status_code, 200)
            self.assertEqual(self.c.get('/', headers={'CF-Connecting-IP':'not-an-ip'}).status_code, 400)
            self.assertEqual(self.c.get('/', base_url='https://www.lotlsquad.com').status_code, 308)
        bucket = Budget(1, 1, capacity=4)
        for i in range(50):
            bucket.accept(i)
        self.assertEqual(len(bucket.buckets), 4)

    def test_no_provider_no_login(self):
        self.app.config['GOOGLE_ID'] = ''
        self.assertNotIn(b'accounts.google.com', self.c.get('/account').data)
        self.assertEqual(self.post('/login', credential='anything').status_code, 403)
        self.assertNotIn(b'Save to profile', self.c.get('/shop.html').data)

    def test_tunnel_session_cookie_and_media_budget(self):
        app = create_app(self.options | dict(TUNNEL=True, LIMITS=True))
        client = app.test_client()
        page = client.get('/account', base_url='https://lotlsquad.com')
        cookie = page.headers['Set-Cookie']
        for part in ('__Host-lotl=', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/'):
            self.assertIn(part, cookie)
        with patch('guard.monotonic', return_value=1e12):
            for _ in range(9):
                resp = client.get('/static/web/suction.webp', base_url='https://lotlsquad.com')
                self.assertEqual(resp.status_code, 200)
                resp.close()
            resp = client.get('/static/web/suction.webp', base_url='https://lotlsquad.com')
            self.assertEqual(resp.status_code, 429)
            self.assertIn('no-store', resp.headers['Cache-Control'])
            self.assertEqual(client.get('/', base_url='https://lotlsquad.com').status_code, 200)

    def test_database_outside_deployed_code(self):
        with self.assertRaises(RuntimeError):
            create_app(self.options | dict(TUNNEL=True, DATABASE='instance/local.db'))
