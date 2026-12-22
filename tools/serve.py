#!/usr/bin/env python3
"""Open Lao Learn on this computer:  python tools/serve.py   then visit http://localhost:8000"""
import functools, http.server, os, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json',
                      '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.json': 'application/json'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def log_message(self, *a):
        pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    app = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'app')
    with http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=app)) as s:
        print(f'Lao Learn is at http://localhost:{port}  (Ctrl+C to stop)')
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass
