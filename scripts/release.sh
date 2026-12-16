#!/usr/bin/env bash
set -euo pipefail

# 1 lệnh phát hành duy nhất cho dự án v3:
# 1) Chạy toàn bộ unit test (Backend GAS + Logic trình duyệt) & kiểm tra cú pháp JS (gồm inline <script> của CommandCenter.html & admin.html)
# 2) Kiểm tra không sót danh xưng 'bạn' trong docs/ và gas/
# 3) Đồng bộ đúng 15 file phẳng từ gas/ sang nhánh 'gas' cho Google Apps Script GitHub Assistant
# 4) Cờ --check: chỉ đồng bộ docs/admin.html + chạy kiểm thử/cú pháp/xưng hô tại chỗ, không commit/push git
# 5) Cờ --push: đẩy cả 'main' và 'gas' lên GitHub

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

JSC="/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
MODE_FLAG="${1:-}"

echo "=== 0. Đồng bộ bản Web độc lập docs/admin.html từ gas/CommandCenter.html ==="
python3 - <<'PY'
from pathlib import Path
src = Path("gas/CommandCenter.html").read_text(encoding="utf-8")
out = src.replace(
    '  <base target="_top">',
    '  <!-- Bản Web độc lập (GitHub Pages) đồng bộ tự động từ gas/CommandCenter.html -->\n  <link rel="manifest" href="manifest.json">\n  <link rel="icon" type="image/svg+xml" href="favicon-dt.svg">\n  <meta name="theme-color" content="#FAFAFC">\n  <meta name="apple-mobile-web-app-capable" content="yes">'
).replace(
    '  <!-- Dữ liệu khởi tạo được Apps Script nhúng thẳng lúc mở hộp thoại -> 0ms chờ tải -->\n  <script id="thcn-bootstrap" type="application/json"><?!= initialSnapshotJson ?></script>',
    '  <script src="config.js"></script>'
)
assert "<?!=" not in out and "initialSnapshotJson" not in out, "Lỗi đồng bộ docs/admin.html: còn sót thẻ template Apps Script!"
assert 'href="favicon-dt.svg"' in out and 'src="config.js"' in out, "Lỗi đồng bộ docs/admin.html: không khớp marker thay thế!"
Path("docs/admin.html").write_text(out, encoding="utf-8")
print("✅ Đã đồng bộ docs/admin.html từ gas/CommandCenter.html")
PY

echo "=== 1. Chạy kiểm thử tự động (GAS v3 + Client Logic) ==="
"$JSC" tests/test_gas.js
"$JSC" tests/test_v5.js
"$JSC" tests/test_intake.js
"$JSC" tests/test_ai_paused.js
"$JSC" tests/test_delete.js
"$JSC" tests/test_five_clients.js
"$JSC" tests/test_fast_open.js
"$JSC" tests/test_formats.js
"$JSC" tests/test_client_logic.js
"$JSC" -e "checkSyntax('docs/config.js'); checkSyntax('docs/logic.js'); checkSyntax('docs/app.js'); checkSyntax('docs/dang-ky-validation.js'); checkSyntax('docs/dang-ky.js'); print('✅ Syntax client JS OK');"

INLINE_TMP="$(mktemp -d)"
TMP_DIR=""
trap 'rm -rf "${INLINE_TMP:-}" "${TMP_DIR:-}"' EXIT
python3 - "$INLINE_TMP" <<'PY'
import re, sys
from pathlib import Path

tmp_dir = Path(sys.argv[1])
targets = ["gas/CommandCenter.html", "docs/admin.html"]
script_re = re.compile(r'<script\b([^>]*)>([\s\S]*?)</script>', re.IGNORECASE)

idx = 0
for html_path in targets:
    html = Path(html_path).read_text(encoding="utf-8")
    count = 0
    for m in script_re.finditer(html):
        attrs = m.group(1) or ""
        body = m.group(2) or ""
        if re.search(r'\bsrc\s*=', attrs, re.IGNORECASE):
            continue
        type_m = re.search(r'\btype\s*=\s*["\']([^"\']+)["\']', attrs, re.IGNORECASE)
        if type_m and type_m.group(1).strip().lower() not in ("text/javascript", "application/javascript", "module"):
            continue
        if not body.strip():
            continue
        idx += 1
        count += 1
        out_file = tmp_dir / f"inline_{idx}.js"
        out_file.write_text(body, encoding="utf-8")
    assert count > 0, f"Không tìm thấy inline <script> trong {html_path}"
    print(f"ℹ️ Đã tách {count} khối inline <script> từ {html_path}")
PY
for js_file in "$INLINE_TMP"/*.js; do
  "$JSC" -e "checkSyntax('$js_file');"
done
rm -rf "$INLINE_TMP"
echo "✅ Syntax inline <script> (CommandCenter.html & admin.html) OK"

echo "=== 2. Kiểm tra danh xưng anh chị (0 'bạn', 0 'anh/chị') ==="
if grep -rn -i "bạn" docs/ gas/ >/dev/null 2>&1; then
  echo "❌ Phát hiện còn chữ 'bạn' trong docs/ hoặc gas/:"
  grep -rn -i "bạn" docs/ gas/
  exit 1
fi
if grep -rn -i "anh/chị" docs/ gas/ >/dev/null 2>&1; then
  echo "❌ Phát hiện còn dấu '/' trong 'anh/chị' tại docs/ hoặc gas/:"
  grep -rn -i "anh/chị" docs/ gas/
  exit 1
fi
echo "✅ 0 lỗi danh xưng trong docs/ và gas/"

if [[ "$MODE_FLAG" == "--check" ]]; then
  echo "✅ Chế độ --check hoàn tất (không commit/push git)."
  exit 0
fi

CURRENT_BRANCH="$(git branch --show-current)"
if [[ "$CURRENT_BRANCH" != "main" ]]; then
  echo "❌ Vui lòng đứng ở nhánh main trước khi đồng bộ (hiện tại: $CURRENT_BRANCH)."
  exit 1
fi

echo "=== 3. Đồng bộ đúng 15 file phẳng sang nhánh 'gas' ==="
TMP_DIR="$(mktemp -d)"
cp gas/appsscript.json gas/*.gs gas/*.html "$TMP_DIR/"

if git show-ref --verify --quiet refs/heads/gas; then
  git checkout gas >/dev/null
  git rm -rf . >/dev/null 2>&1 || true
else
  git checkout --orphan gas >/dev/null
  git rm -rf . >/dev/null 2>&1 || true
fi

cp "$TMP_DIR"/* .
git add appsscript.json Core.gs SeedData.gs Setup.gs ClientApi.gs ExportEngine.gs CommandCenterApi.gs MenuAndBackup.gs CommandCenter.html \
  SeedV5.gs Journey.gs Orchestrator.gs AiEngine.gs CommandCenterV5.gs Intake.gs

if git diff --cached --quiet; then
  echo "ℹ️ Nhánh 'gas' đã mới nhất."
else
  git commit -m "Sync v5 flat Apps Script bundle (15 files)"
  echo "✅ Đã đồng bộ nhánh 'gas' (15 file phẳng ở thư mục gốc)."
fi

git checkout main >/dev/null

echo "=== Danh sách file trên nhánh 'gas' ==="
git ls-tree -r --name-only gas

if [[ "$MODE_FLAG" == "--push" ]]; then
  echo "=== 4. Đẩy nhánh main và gas lên GitHub ==="
  git push origin main gas
  echo "✅ Đã đẩy cả main và gas lên GitHub!"
fi
