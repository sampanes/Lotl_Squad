"""Google Identity Services. Only the ID token enters the app, during login."""
from collections import OrderedDict
import re
import secrets
from threading import Lock
from time import monotonic

from flask import abort, session
from google.auth import exceptions
from google.auth.transport.requests import Request
from google.oauth2 import id_token


class GoogleKeys:
    """Bound network time and reuse Google's public signing certificates."""

    def __init__(self):
        self.lock = Lock()
        self.cached = None
        self.expires = 0

    def __call__(self, url, method='GET'):
        if not self.lock.acquire(blocking=False):
            abort(503)
        try:
            if self.cached and self.url == url and monotonic() < self.expires:
                return self.cached
            response = Request()(url, method=method, timeout=4)
            if response.status == 200:
                age = int(response.headers.get('Age', 0))
                ttl = re.search(r'max-age=(\d+)', response.headers.get('Cache-Control', ''))
                if ttl and int(ttl[1]) > age:
                    self.cached, self.url = response, url
                    self.expires = monotonic() + min(3600, int(ttl[1]) - age)
            return response
        finally:
            self.lock.release()


class SignIn:
    def __init__(self):
        self.keys = GoogleKeys()
        self.pending = OrderedDict()
        self.lock = Lock()

    def start(self):
        with self.lock:
            self.pending.pop(session.get('nonce'), None)
            nonce = session['nonce'] = secrets.token_urlsafe(32)
            self.pending[nonce] = monotonic() + 300
            if len(self.pending) > 1024:
                self.pending.popitem(last=False)
            return nonce

    def verify(self, token, audience):
        nonce = session.pop('nonce', None)
        with self.lock:
            if not nonce or self.pending.pop(nonce, 0) <= monotonic():
                abort(403)
        if not token or len(token) > 8192:
            abort(400)
        try:
            claims = id_token.verify_oauth2_token(token, self.keys, audience=audience)
        except exceptions.TransportError:
            abort(503)
        except (ValueError, KeyError, TypeError, exceptions.GoogleAuthError):
            abort(403)
        if (claims.get('nonce') != nonce or claims.get('email_verified') is not True
                or not claims.get('email') or not claims.get('sub')):
            abort(403)
        return claims
