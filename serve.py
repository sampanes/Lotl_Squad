"""Run the reviewed release locally. Only cloudflared should reach this socket."""
from waitress import serve

from guard import BODY_LIMIT


def run(application):
    serve(application, host='127.0.0.1', port=5000 if application.config['TUNNEL'] else 5057,
          threads=4, connection_limit=48, backlog=64, channel_timeout=20,
          cleanup_interval=5, max_request_body_size=BODY_LIMIT,
          max_request_header_size=16384, outbuf_high_watermark=262144,
          outbuf_overflow=262144, expose_tracebacks=False)


if __name__ == '__main__':
    from application import application
    run(application)
