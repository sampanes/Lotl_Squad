from datetime import timedelta
from base64 import b64encode
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
from threading import Lock

from flask import (Flask, abort, make_response, redirect, render_template,
                   request, send_from_directory, session, url_for)

import guard
from identity import SignIn
from store import PHOTOS, STATUS, current_user, db, product, setup

ROOT = Path(__file__).resolve().parent
DEFAULT_EMBRYO_PATH = '/lab/embryo/'
PAGES = {'index': 'Lotl Squad', 'care': 'Axolotl care', 'glossary': 'Glossary of terms',
         'gallery': 'Gallery', 'rent': 'Rent'}
ASSETS = {'web/' + photo + '.webp' for photo in PHOTOS} | {
    'web/suction.webp', 'web/lotl_squad_white_on_clear.webp', 'images/favicon-32x32.png',
    'css/main.css', 'signin.js', 'audio/squad-up-lounge-loop.mp3',
}


def create_app(config=None):
    app = Flask(__name__, static_folder=None)
    tunnel = os.environ.get('LOTL_TUNNEL') == '1'
    database = os.environ.get('LOTL_DATABASE')
    app.config.update(
        DATABASE=database or str(ROOT / 'instance' / 'preview.sqlite3'),
        GOOGLE_ID=os.environ.get('LOTL_GOOGLE_ID', '').strip(),
        OWNER=os.environ.get('LOTL_OWNER_SUB', '').strip(),
        PREVIEW_ADMINS=os.environ.get('LOTL_PREVIEW_ADMINS', ''),
        SECRET_KEY=secrets.token_bytes(32), PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
        SESSION_COOKIE_NAME='lotl_preview',
        SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
        SESSION_REFRESH_EACH_REQUEST=False,
        TRUSTED_HOSTS=['lotlsquad.com', 'www.lotlsquad.com', '127.0.0.1', 'localhost'],
        TUNNEL=tunnel, LIMITS=True, MAX_CONTENT_LENGTH=guard.BODY_LIMIT,
        PUBLIC=set(PAGES) | {'static', 'shop', 'embryo'},
        EMBRYO_PATH=os.environ.get('LOTL_EMBRYO_PATH', DEFAULT_EMBRYO_PATH),
        EMBRYO_FILE=ROOT / 'lab' / 'embryo-built.html',
        EMBRYO_SCRIPT_HASHES=(),
    )
    app.config.update(config or {})
    embryo_path = app.config['EMBRYO_PATH']
    if not re.fullmatch(r'/(?:[a-zA-Z0-9_-]+/)+', embryo_path):
        raise ValueError('LOTL_EMBRYO_PATH must be an absolute URL path ending with a slash.')
    if app.config['TUNNEL']:
        path = Path(app.config['DATABASE'])
        if not path.is_absolute() or path.resolve().is_relative_to(ROOT):
            raise RuntimeError('Set LOTL_DATABASE to an absolute path outside the release.')
        app.config.update(SESSION_COOKIE_NAME='__Host-lotl', SESSION_COOKIE_SECURE=True,
                          TRUSTED_HOSTS=['lotlsquad.com', 'www.lotlsquad.com', '127.0.0.1'])
    owners = {value.strip() for value in app.config['OWNER'].split(',') if value.strip()}
    preview_admins = set()
    if not app.config['TUNNEL']:
        for line in app.config['PREVIEW_ADMINS'].splitlines():
            address = line.strip().lower()
            if address:
                if not re.fullmatch(r'[a-z0-9.]+@gmail\.com', address):
                    raise ValueError('Use one Gmail address per line for preview administrators.')
                preview_admins.add(address)
    setup(app)
    login_budget = guard.install(app)
    sign_in = SignIn()
    app.jinja_env.globals.update(photos=PHOTOS, statuses=STATUS)

    @app.errorhandler(sqlite3.OperationalError)
    def busy(_error):
        return 'Store temporarily unavailable. Please try again later.', 503

    @app.route('/static/<path:filename>')
    def static(filename):
        if filename not in ASSETS:
            abort(404)
        return send_from_directory(ROOT / 'static', filename)

    # The release build produces one self-contained lab HTML file. Its inline
    # scripts are explicitly authorized by hashes scoped to this endpoint.
    embryo_file = Path(app.config['EMBRYO_FILE'])
    embryo_html = None
    if embryo_file.is_file():
        embryo_html = embryo_file.read_text(encoding='utf-8')
        scripts = re.findall(r'<script\b[^>]*>(.*?)</script\s*>', embryo_html,
                             flags=re.DOTALL | re.IGNORECASE)
        if len(scripts) != 2:
            raise RuntimeError('Unexpected script layout in built embryo viewer.')
        app.config['EMBRYO_SCRIPT_HASHES'] = tuple(
            "'sha256-" + b64encode(sha256(script.encode('utf-8')).digest()).decode('ascii') + "'"
            for script in scripts)

    def embryo():
        if embryo_html is None:
            abort(404)
        response = make_response(embryo_html)
        response.headers['X-Robots-Tag'] = 'noindex'
        response.add_etag()
        return response.make_conditional(request)

    app.add_url_rule(embryo_path, 'embryo', embryo)
    if embryo_path != DEFAULT_EMBRYO_PATH:
        def previous_embryo():
            query = request.query_string.decode('ascii', errors='replace')
            return redirect(embryo_path + ('?' + query if query else ''), 308)
        app.add_url_rule(DEFAULT_EMBRYO_PATH, 'previous_embryo', previous_embryo)

    @app.before_request
    def csrf():
        if request.method == 'POST':
            expected = session.get('csrf')
            supplied = request.form.get('csrf', '')
            if not expected or not secrets.compare_digest(expected.encode(), supplied.encode()):
                abort(403)

    # Public HTML contains no account details or session tokens. Cache only fixed pages.
    pages = {}
    catalog_lock = Lock()

    def public_page():
        with catalog_lock:
            if request.endpoint not in pages:
                if request.endpoint == 'shop':
                    items = db().execute("""SELECT * FROM products WHERE status != 'draft'
                        ORDER BY CASE status WHEN 'available' THEN 0 WHEN 'sold' THEN 1
                        ELSE 2 END, id DESC LIMIT 100""").fetchall()
                    html = render_template('shop.html', the_title='Shop', items=items,
                                           profiles=bool(app.config['GOOGLE_ID']))
                else:
                    html = render_template(request.endpoint + '.html', the_title=PAGES[request.endpoint],
                                           glossary_items=terms)
                pages[request.endpoint] = html.encode()
            response = make_response(pages[request.endpoint])
        response.add_etag()
        return response.make_conditional(request)

    terms = json.loads((ROOT / 'glossary_items.json').read_text(encoding='utf-8'))
    for name in PAGES:
        app.add_url_rule('/' + name + '.html', name, public_page)
    app.add_url_rule('/', 'index', public_page)
    app.add_url_rule('/shop.html', 'shop', public_page)

    def private(template, title, **context):
        if 'csrf' not in session:
            session['csrf'] = secrets.token_urlsafe(32)
        return render_template(template, the_title=title, csrf=session['csrf'], **context)

    def can_manage(user):
        if user['sub'] in owners:
            return True
        address = user['email'].lower()
        return address in preview_admins and db().execute(
            'SELECT 1 FROM preview_admins WHERE email=? AND sub=?',
            (address, user['sub'])).fetchone() is not None

    def authorized(owner=False):
        user = current_user()
        if not user or (owner and not can_manage(user)):
            abort(403)
        return user

    @app.get('/account')
    def account():
        user = current_user()
        selected = request.args.get('save', type=int)
        if selected is not None:
            if not 1 <= selected <= 2147483647:
                abort(404)
            product(selected)
        if not user:
            enabled = app.config['GOOGLE_ID']
            session['selected'] = selected
            return private('signin.html', 'My profile', google_id=enabled,
                           nonce=sign_in.start() if enabled else None)
        saved = db().execute("""SELECT p.* FROM products p JOIN favorites f ON p.id=f.product
            WHERE f.sub=? AND p.status!='draft' ORDER BY p.name""", (user['sub'],)).fetchall()
        return private('account.html', 'My profile', user=user, saved=saved,
                       selection=product(selected) if selected else None,
                       owner=can_manage(user))

    @app.post('/login')
    def login():
        if not app.config['GOOGLE_ID'] or current_user():
            abort(403)
        if not login_budget.accept('all'):
            abort(429)
        claims = sign_in.verify(request.form.get('credential'), app.config['GOOGLE_ID'])
        token = secrets.token_urlsafe(32)
        with db() as con:
            con.execute("""INSERT INTO users(sub,email,name,session_key) VALUES (?,?,?,?)
                          ON CONFLICT(sub) DO UPDATE SET
                          email=excluded.email,session_key=excluded.session_key""",
                        (claims['sub'], claims['email'], (claims.get('given_name') or 'Lotl fan')[:48], token))
            # Enroll only from a verified Google sign-in. Never replace a bound subject.
            address = claims['email'].lower()
            if address in preview_admins:
                con.execute('INSERT OR IGNORE INTO preview_admins(email,sub) VALUES (?,?)',
                            (address, claims['sub']))
        selected = session.get('selected')
        session.clear()
        session.permanent = True
        session['user'] = token
        return redirect(url_for('account', save=selected), 303)

    @app.post('/account')
    def profile():
        user = authorized()
        action = request.form.get('action')
        with db() as con:
            if action == 'name':
                name = request.form.get('name', '').strip()
                if not 1 <= len(name) <= 48:
                    abort(400)
                con.execute('UPDATE users SET name=? WHERE sub=?', (name, user['sub']))
            elif action in ('save', 'remove'):
                pid = request.form.get('product', type=int)
                if not pid or not 1 <= pid <= 2147483647:
                    abort(400)
                product(pid)
                if action == 'save':
                    con.execute('INSERT OR IGNORE INTO favorites VALUES (?,?)', (user['sub'], pid))
                else:
                    con.execute('DELETE FROM favorites WHERE sub=? AND product=?', (user['sub'], pid))
            elif action == 'logout':
                con.execute('UPDATE users SET session_key=? WHERE session_key=?',
                            (secrets.token_urlsafe(32), user['session_key']))
                session.clear()
                return redirect(url_for('shop'), 303)
            elif action == 'delete' and request.form.get('confirm') == 'DELETE':
                con.execute('DELETE FROM users WHERE sub=?', (user['sub'],))
                session.clear()
                return redirect(url_for('index'), 303)
            else:
                abort(400)
        return redirect(url_for('account'), 303)

    @app.get('/manage')
    def manage():
        authorized(owner=True)
        items = db().execute('SELECT * FROM products ORDER BY id DESC').fetchall()
        return private('manage.html', 'Manage products', items=items)

    @app.route('/manage/product', defaults={'pid': None}, methods=['GET', 'POST'])
    @app.route('/manage/product/<int:pid>', methods=['GET', 'POST'])
    def edit_product(pid):
        authorized(owner=True)
        if pid is not None and pid > 2147483647:
            abort(404)
        old = product(pid, public=False) if pid is not None else {}
        if request.method == 'GET':
            return private('edit.html', 'Edit product' if old else 'Add product', item=old)
        form = request.form
        name, description, price, payment = (form.get(k, '').strip() for k in
                                             ('name', 'description', 'price', 'payment'))
        status, photo = form.get('status'), form.get('photo')
        if (not 1 <= len(name) <= 80 or '\n' in name or '\r' in name or len(description) > 600 or status not in STATUS
                or photo not in PHOTOS or (price and not re.fullmatch(r'[0-9]{1,5}(?:\.[0-9]{1,2})?', price))):
            abort(400, 'Check the title, description, photo, status and price.')
        dollars, _, fraction = price.partition('.')
        cents = int(dollars) * 100 + int(fraction.ljust(2, '0')) if price else None
        if payment and (not cents or not re.fullmatch(r'https://buy\.stripe\.com/[a-zA-Z0-9_]{6,128}', payment)):
            abort(400, 'Use a Stripe payment link and a matching positive price.')
        values = (name, description, photo, status, cents, payment)
        with catalog_lock:
            with db() as con:
                if pid is None:
                    if con.execute('SELECT count(*) FROM products').fetchone()[0] >= 100:
                        abort(409, 'The catalog holds 100 products. Edit an existing listing.')
                    con.execute("""INSERT INTO products(name,description,photo,status,cents,payment)
                                   VALUES (?,?,?,?,?,?)""", values)
                else:
                    changed = con.execute("""UPDATE products SET name=?,description=?,photo=?,
                        status=?,cents=?,payment=?,revision=revision+1 WHERE id=? AND revision=?""",
                        values + (pid, form.get('revision')))
                    if not changed.rowcount:
                        abort(409, 'This listing changed. Reopen it before saving.')
            pages.pop('shop', None)
        return redirect(url_for('manage'), 303)

    return app
