#!/usr/bin/env python3
"""Open Lao Learn on this computer:  python tools/serve.py   then visit http://localhost:8000

Builds the app first and shows exactly what will be published.
"""
import functools, http.server, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.webmanifest': 'application/manifest+json',
                      '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.json': 'application/json'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    version, n, _ = build.build()
    with http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Handler, directory=build.DIST)) as s:
        print(f'Lao Learn {version} is at http://localhost:{port}  (Ctrl+C to stop)')
        try:
            s.serve_forever()
        except KeyboardInterrupt:
            pass
