#!/usr/bin/env python3
"""Static file server for Ultimate Aptitude + a tiny write endpoint.

Serves the app over http AND accepts POST /api/log, writing the posted
Markdown to practice-log.md in the repo root so finished sessions are
durably saved (not just browser localStorage). Any plain static server
also works — logging then stays in localStorage + the Export button.
"""
import http.server
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
LOG_PATH = os.path.join(HERE, 'practice-log.md')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8137


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HERE, **kwargs)

    def end_headers(self):
        # dev server: always serve fresh files, never let the browser cache JS
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_POST(self):
        if self.path != '/api/log':
            self.send_error(404)
            return
        length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(length).decode('utf-8')
        try:
            with open(LOG_PATH, 'w', encoding='utf-8') as f:
                f.write(body)
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"ok":true}')
        except OSError as e:
            self.send_response(500)
            self.end_headers()
            self.wfile.write(str(e).encode('utf-8'))

    def log_message(self, *args):
        pass  # quiet


if __name__ == '__main__':
    with http.server.ThreadingHTTPServer(('', PORT), Handler) as httpd:
        print(f'Ultimate Aptitude on http://localhost:{PORT}  (log -> {LOG_PATH})')
        httpd.serve_forever()
