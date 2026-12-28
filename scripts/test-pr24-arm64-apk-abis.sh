#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
verifier="$repo_root/scripts/verify-pr24-arm64-apk-abis.sh"
build_script="$repo_root/scripts/build-android-debug-local-only.sh"
temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/pr24-arm64-abi-test.XXXXXX")"
trap 'rm -rf -- "$temp_dir"' EXIT

if ! grep -Fq -- "-PreactNativeArchitectures=arm64-v8a" "$build_script"; then
  echo "FAIL: local-only build does not pass the arm64-v8a Gradle property." >&2
  exit 1
fi
printf 'PASS: local-only build requests arm64-v8a.\n'

python3 - "$temp_dir" <<'PY'
import pathlib
import sys
import zipfile

root = pathlib.Path(sys.argv[1])
fixtures = {
    "arm64.apk": [
        ("lib/arm64-v8a/libreactnative.so", b"rn"),
        ("lib/arm64-v8a/libhermes.so", b"hermes"),
    ],
    "multi.apk": [
        ("lib/arm64-v8a/libreactnative.so", b"rn"),
        ("lib/x86_64/libreactnative.so", b"rn-x64"),
    ],
    "no-libs.apk": [("classes.dex", b"dex")],
}
for filename, members in fixtures.items():
    with zipfile.ZipFile(root / filename, "w") as archive:
        for path, data in members:
            archive.writestr(path, data)
PY

if ! bash "$verifier" "$temp_dir/arm64.apk"; then
  echo "FAIL: arm64-only APK fixture was rejected." >&2
  exit 1
fi
if bash "$verifier" "$temp_dir/multi.apk" > "$temp_dir/multi.log" 2>&1; then
  echo "FAIL: APK with a second ABI was accepted." >&2
  exit 1
fi
grep -Fq 'lib/x86_64/' "$temp_dir/multi.log" || {
  echo "FAIL: multi-ABI rejection did not identify the unexpected path." >&2
  cat "$temp_dir/multi.log" >&2
  exit 1
}
if bash "$verifier" "$temp_dir/no-libs.apk" > "$temp_dir/no-libs.log" 2>&1; then
  echo "FAIL: APK with no native libraries was accepted." >&2
  exit 1
fi
grep -Fq 'contains no arm64-v8a native libraries' "$temp_dir/no-libs.log" || {
  echo "FAIL: missing-native-library rejection did not identify the problem." >&2
  cat "$temp_dir/no-libs.log" >&2
  exit 1
}

printf 'PASS: APK ABI validation accepts arm64-only and rejects extra/missing ABIs.\n'
