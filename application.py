"""WSGI entry point. Use serve.py for the bounded Waitress runner."""
from lotl import create_app

application = create_app()

if __name__ == '__main__':
    from serve import run
    run(application)
