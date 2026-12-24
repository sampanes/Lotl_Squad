"""Small local store. Database files belong outside the published snapshot."""
from pathlib import Path
import sqlite3

from flask import current_app, g

PHOTOS = {
    'baby_mel_long_side': 'Baby melanoid, side view',
    'baby_two_wilds_front': 'Two wild types, front view',
    'baby_wilds_two_side': 'Two wild types, side view',
    'baby_wild_above': 'Wild type from above',
    'baby_wild_glamor_angle': 'Wild type at an angle',
    'baby_wild_glamor_angle_side': 'Wild type in profile',
    'tomato_touchup': 'Tomato',
    'coyote_eye': 'Coyote',
    'xochitl_eye': 'Xochitl',
}
STATUS = {'draft': 'Draft', 'available': 'Available', 'sold': 'Sold out', 'archive': 'Archive'}


def db():
    if 'db' not in g:
        con = sqlite3.connect(current_app.config['DATABASE'], timeout=0.5)
        g.db = con
        con.row_factory = sqlite3.Row
        con.execute('PRAGMA foreign_keys = ON')
        con.execute('PRAGMA max_page_count = 32768')
    return g.db


def setup(app):
    @app.teardown_appcontext
    def close(_error):
        if con := g.pop('db', None):
            con.close()

    with app.app_context():
        Path(app.config['DATABASE']).parent.mkdir(parents=True, exist_ok=True)
        with db() as con:
            con.executescript("""
                CREATE TABLE IF NOT EXISTS users (
                    sub TEXT PRIMARY KEY, email TEXT NOT NULL,
                    name TEXT NOT NULL, session_key TEXT NOT NULL UNIQUE
                );
                CREATE TABLE IF NOT EXISTS preview_admins (
                    email TEXT PRIMARY KEY, sub TEXT NOT NULL UNIQUE
                    REFERENCES users(sub) ON DELETE CASCADE
                );
                CREATE TABLE IF NOT EXISTS products (
                    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
                    description TEXT NOT NULL, photo TEXT NOT NULL,
                    status TEXT NOT NULL CHECK (status IN ('draft','available','sold','archive')),
                    cents INTEGER CHECK (cents >= 0), payment TEXT NOT NULL DEFAULT '',
                    revision INTEGER NOT NULL DEFAULT 1
                );
                CREATE TABLE IF NOT EXISTS favorites (
                    sub TEXT REFERENCES users(sub) ON DELETE CASCADE,
                    product INTEGER REFERENCES products(id) ON DELETE CASCADE,
                    PRIMARY KEY(sub, product)
                );
            """)
            if not con.execute('SELECT 1 FROM products LIMIT 1').fetchone():
                con.executemany("""INSERT INTO products(name, description, photo, status)
                                    VALUES (?, ?, ?, 'archive')""", [
                    ('Melanoid', 'A side view of a young melanoid from our photo collection.',
                     'baby_mel_long_side'),
                    ('Wild type', 'Two of our wild-type hatchlings, photographed head-on.',
                     'baby_two_wilds_front'),
                ])


def current_user():
    from flask import session
    if token := session.get('user'):
        return db().execute('SELECT * FROM users WHERE session_key=?', (token,)).fetchone()


def product(pid, *, public=True):
    from flask import abort
    row = db().execute('SELECT * FROM products WHERE id=?', (pid,)).fetchone()
    if not row or (public and row['status'] == 'draft'):
        abort(404)
    return row
