#!/usr/bin/env bash
set -euo pipefail

if (($# < 1 || $# > 2)); then
  echo "ERROR [apk-abi]: expected APK path and optional ABI (arm64-v8a or x86_64)." >&2
  exit 2
fi

apk_path="$1"
expected_abi="${2:-arm64-v8a}"
case "$expected_abi" in
  arm64-v8a|x86_64) ;;
  *) echo "ERROR [apk-abi]: unsupported ABI: $expected_abi" >&2; exit 2 ;;
esac
if [[ -L "$apk_path" || ! -f "$apk_path" || ! -s "$apk_path" ]]; then
  echo "ERROR [apk-abi]: APK must be a non-empty regular file, not a symlink." >&2
  exit 1
fi
if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR [apk-abi]: Python 3 is required to inspect APK contents." >&2
  exit 2
fi

python3 - "$apk_path" "$expected_abi" <<'PY'
import pathlib
import sys
import zipfile

apk_path = pathlib.Path(sys.argv[1])
expected_abi = sys.argv[2]
try:
    with zipfile.ZipFile(apk_path) as archive:
        entries = archive.namelist()
except (OSError, zipfile.BadZipFile) as error:
    print(f"ERROR [apk-abi]: could not inspect APK contents: {error}", file=sys.stderr)
    raise SystemExit(1)

expected_prefix = f"lib/{expected_abi}/"
library_count = 0
for entry in entries:
    if not entry.startswith("lib/") or entry == "lib/":
        continue
    relative_path = entry[len(expected_prefix):] if entry.startswith(expected_prefix) else ""
    if relative_path and "/" not in relative_path and relative_path.endswith(".so") and not entry.endswith("/"):
        library_count += 1
        continue
    print(f"ERROR [apk-abi]: expected only {expected_abi}; found unexpected native-library path: {entry}", file=sys.stderr)
    raise SystemExit(1)

if library_count == 0:
    print(f"ERROR [apk-abi]: APK contains no {expected_abi} native libraries.", file=sys.stderr)
    raise SystemExit(1)

print(f"OK [apk-abi]: found {library_count} {expected_abi} native libraries and no other lib/ ABI.")
PY
