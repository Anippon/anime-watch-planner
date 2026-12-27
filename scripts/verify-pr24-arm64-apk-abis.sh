#!/usr/bin/env bash
set -euo pipefail

if (($# != 1)); then
  echo "ERROR [apk-abi]: expected one APK path." >&2
  exit 2
fi

apk_path="$1"
if [[ -L "$apk_path" || ! -f "$apk_path" || ! -s "$apk_path" ]]; then
  echo "ERROR [apk-abi]: APK must be a non-empty regular file, not a symlink." >&2
  exit 1
fi
if ! command -v python3 >/dev/null 2>&1; then
  echo "ERROR [apk-abi]: Python 3 is required to inspect APK contents." >&2
  exit 2
fi

python3 - "$apk_path" <<'PY'
import pathlib
import sys
import zipfile

apk_path = pathlib.Path(sys.argv[1])
try:
    with zipfile.ZipFile(apk_path) as archive:
        entries = archive.namelist()
except (OSError, zipfile.BadZipFile) as error:
    print(f"ERROR [apk-abi]: could not inspect APK contents: {error}", file=sys.stderr)
    raise SystemExit(1)

arm64_prefix = "lib/arm64-v8a/"
arm64_library_count = 0
for entry in entries:
    if not entry.startswith("lib/") or entry in ("lib/", arm64_prefix):
        continue
    relative_path = entry[len(arm64_prefix):] if entry.startswith(arm64_prefix) else ""
    if (
        relative_path
        and "/" not in relative_path
        and relative_path.endswith(".so")
        and not entry.endswith("/")
    ):
        arm64_library_count += 1
        continue
    print(f"ERROR [apk-abi]: unexpected native-library path: {entry}", file=sys.stderr)
    raise SystemExit(1)

if arm64_library_count == 0:
    print("ERROR [apk-abi]: APK contains no arm64-v8a native libraries.", file=sys.stderr)
    raise SystemExit(1)

print(
    f"OK [apk-abi]: found {arm64_library_count} arm64-v8a native libraries "
    "and no other lib/ ABI."
)
PY
