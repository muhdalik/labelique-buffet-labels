import http.server, socketserver
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()
with socketserver.TCPServer(("", 8080), H) as s:
    print("serving Buffet-Labels on http://localhost:8080 (no-cache)")
    s.serve_forever()
