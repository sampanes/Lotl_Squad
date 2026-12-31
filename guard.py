"""Single-process origin limits, behind the loopback-only Cloudflare tunnel."""
from collections import OrderedDict
from ipaddress import ip_address, ip_network
from threading import Lock
from time import monotonic

from flask import abort, redirect, request

BODY_LIMIT = 16 * 1024


class Budget:
    """Token buckets. Costs are in requests, refill rates in requests per second."""

    def __init__(self, burst, rate, capacity=2048):
        self.burst, self.rate, self.capacity = burst, rate, capacity
        self.buckets = OrderedDict()
        self.lock = Lock()

    def accept(self, key, cost=1):
        with self.lock:
            now = monotonic()
            tokens, last = self.buckets.pop(key, (self.burst, now))
            tokens = min(self.burst, tokens + (now - last) * self.rate)
            allowed = tokens >= cost
            self.buckets[key] = (tokens - (cost if allowed else 0), now)
            if len(self.buckets) > self.capacity:
                self.buckets.popitem(last=False)
            return allowed


def visitor(tunnel):
    address = request.remote_addr
    if tunnel and address == '127.0.0.1':
        address = request.headers.get('CF-Connecting-IP', address)
    try:
        ip = ip_address(address)
    except ValueError:
        abort(400)
    return str(ip_network((ip, 64), strict=False)) if ip.version == 6 else str(ip)


def install(app):
    total = Budget(160, 45, 1)
    clients = Budget(80, 8)
    writes = Budget(12, 0.5)
    logins = Budget(5, 0.1)
    all_logins = Budget(10, 1, 1)

    # Bound file traffic even if cache misses arrive from many addresses.
    output = Budget(4 * 1024**2, 1024**2, 1)
    per_visitor = Budget(2 * 1024**2, 256 * 1024)

    @app.before_request
    def guard():
        if app.config['LIMITS']:
            key = visitor(app.config['TUNNEL'])
            if not clients.accept(key) or not total.accept('all'):
                abort(429)
            if request.method == 'POST':
                if not writes.accept(key):
                    abort(429)
                if request.endpoint == 'login' and not logins.accept(key):
                    abort(429)
        if (request.content_length or 0) > BODY_LIMIT:
            abort(413)
        if request.method == 'POST':
            if request.mimetype != 'application/x-www-form-urlencoded':
                abort(415)
            if request.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
                abort(403)
        if app.config['TUNNEL'] and request.host.lower() == 'www.lotlsquad.com':
            if request.method not in ('GET', 'HEAD'):
                abort(400)
            return redirect('https://lotlsquad.com' + request.full_path.rstrip('?'), 308)

    @app.after_request
    def headers(response):
        if (app.config['LIMITS'] and request.endpoint in {'static', 'embryo'}
                and request.method == 'GET' and response.status_code in (200, 206)):
            length = response.content_length or 0
            if not (per_visitor.accept(visitor(app.config['TUNNEL']), length)
                    and output.accept('all', length)):
                response.close()
                response = app.response_class('Please slow down.', status=429)
        h = response.headers
        if response.status_code == 429:
            h['Retry-After'] = '10'
        if response.status_code not in (200, 304) or request.endpoint not in app.config['PUBLIC']:
            h['Cache-Control'] = 'private, no-store'
        elif request.endpoint == 'static':
            h['Cache-Control'] = 'public, max-age=86400'
        else:
            h['Cache-Control'] = 'public, max-age=60, s-maxage=300'
        h['Referrer-Policy'] = ('strict-origin-when-cross-origin' if app.config['TUNNEL']
                                else 'no-referrer-when-downgrade') if request.endpoint == 'account' else 'no-referrer'
        h['X-Content-Type-Options'] = 'nosniff'
        h['X-Frame-Options'] = 'DENY'
        h['Permissions-Policy'] = 'camera=(), microphone=(), geolocation=()'
        h['Cross-Origin-Opener-Policy'] = 'same-origin-allow-popups'
        gis = ' https://accounts.google.com/gsi/' if request.endpoint == 'account' else ''
        lab_scripts = ''
        if request.endpoint == 'embryo' and response.status_code in (200, 304):
            lab_scripts = ' ' + ' '.join(app.config['EMBRYO_SCRIPT_HASHES'])
            lab_scripts += ' https://cdn.jsdelivr.net/npm/three@0.170.0/'
        h['Content-Security-Policy'] = (
            "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
            "form-action 'self'; img-src 'self' data: https://*.googleusercontent.com; "
            f"style-src 'self' 'unsafe-inline'{gis}; script-src 'self'{gis}{lab_scripts}; "
            f"connect-src 'self'{gis}; frame-src 'self'{gis}"
        )
        return response

    return all_logins
