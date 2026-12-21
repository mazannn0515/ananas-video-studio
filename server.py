"""Lightweight zero-dependency HTTP server for Ananas Video Studio.
Serves static files and provides a /health endpoint for 24/7 or daytime-only keep-alive pings.
"""
import http.server
import json
import os
import socketserver
from datetime import datetime, timezone

PORT = int(os.environ.get("PORT", 7860))
DIRECTORY = os.path.dirname(os.path.abspath(__file__))


class AnanasHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        if self.path == "/health":
            payload = {
                "status": "ok",
                "service": "ananas-video-studio",
                "utc_time": datetime.now(timezone.utc).isoformat(),
                "cost": "$0",
            }
            body = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("0.0.0.0", PORT), AnanasHandler) as httpd:
        print(f"Ananas Video Studio running on http://0.0.0.0:{PORT}")
        httpd.serve_forever()
