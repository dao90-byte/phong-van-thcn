#!/usr/bin/env python3
"""
Sandbox cục bộ để chạy thử toàn bộ hệ thống mà KHÔNG chạm dữ liệu khách thật.

  python3 scripts/sandbox/serve.py            # http://localhost:8765/admin.html  (PIN: 1234)

- Phục vụ thư mục docs/ như GitHub Pages.
- Thay config.js bằng bản sandbox: nạp tests/mock_gas.js + gas/*.gs thật vào trình duyệt
  và chặn fetch() tới API_URL (xem scripts/sandbox/mock-backend.js).
"""
import http.server
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
PORT = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8765))

GAS_FILES = ["Core.gs", "SeedData.gs", "Setup.gs", "ClientApi.gs",
             "ExportEngine.gs", "CommandCenterApi.gs", "MenuAndBackup.gs",
             "SeedV5.gs", "Journey.gs", "Orchestrator.gs", "AiEngine.gs", "CommandCenterV5.gs", "Intake.gs"]

SANDBOX_CONFIG = """
window.APP_CONFIG = {
  API_URL: 'https://sandbox.local/exec',
  BRAND_NAME: 'Phỏng vấn Thương hiệu Cá nhân',
  CONSULTANT_NAME: 'Thuận'
};
(function () {
  var files = ['/__sandbox/tests/mock_gas.js'].concat(%s.map(function (f) { return '/__sandbox/gas/' + f; }))
    .concat(['/__sandbox/scripts/sandbox/mock-backend.js']);
  files.forEach(function (src) { document.write('<script src="' + src + '"><\\/script>'); });
})();
""" % (str(GAS_FILES).replace("'", '"'))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(DOCS), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send(self, body: bytes, ctype: str):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0].split("#")[0]
        if path == "/config.js":
            return self._send(SANDBOX_CONFIG.encode("utf-8"), "application/javascript; charset=utf-8")
        if path.startswith("/__sandbox/"):
            rel = path[len("/__sandbox/"):]
            target = (ROOT / rel).resolve()
            if ROOT not in target.parents or not target.is_file():
                self.send_error(404)
                return
            return self._send(target.read_bytes(), "application/javascript; charset=utf-8")
        return super().do_GET()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    http.server.ThreadingHTTPServer.request_queue_size = 128  # trang mở hơn 15 tệp cùng lúc
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as srv:
        print(f"Sandbox: http://localhost:{PORT}/admin.html  (PIN 1234)")
        srv.serve_forever()
