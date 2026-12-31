#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
verifier="$repo_root/scripts/verify-pr24-arm64-apk-abis.sh"
build_script="$repo_root/scripts/build-android-debug-local-only.sh"
temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/pr24-android-abi-test.XXXXXX")"
trap 'rm -rf -- "$temp_dir"' EXIT

if ! grep -Fq -- "-PreactNativeArchitectures=arm64-v8a" "$build_script"; then
  echo "FAIL: phone build does not pass the arm64-v8a Gradle property." >&2
  exit 1
fi
printf 'PASS: phone build requests arm64-v8a.\n'

python3 - "$temp_dir" <<'PY'
import pathlib
import sys
import zipfile

root = pathlib.Path(sys.argv[1])
fixtures = {
    "arm64.apk": [
        ("lib/arm64-v8a/libreactnative.so", b"rn-arm64"),
        ("lib/arm64-v8a/libhermes.so", b"hermes-arm64"),
    ],
    "x86_64.apk": [
        ("lib/x86_64/libreactnative.so", b"rn-x86"),
        ("lib/x86_64/libhermes.so", b"hermes-x86"),
    ],
    "multi.apk": [
        ("lib/arm64-v8a/libreactnative.so", b"rn-arm64"),
        ("lib/x86_64/libreactnative.so", b"rn-x86"),
    ],
    "no-libs.apk": [("classes.dex", b"dex")],
}
for filename, members in fixtures.items():
    with zipfile.ZipFile(root / filename, "w") as archive:
        for path, data in members:
            archive.writestr(path, data)
PY

bash "$verifier" "$temp_dir/arm64.apk" arm64-v8a
bash "$verifier" "$temp_dir/x86_64.apk" x86_64
if bash "$verifier" "$temp_dir/x86_64.apk" arm64-v8a > "$temp_dir/wrong-abi.log" 2>&1; then
  echo "FAIL: x86_64 APK was accepted as an arm64-v8a phone APK." >&2
  exit 1
fi
grep -Fq 'lib/x86_64/' "$temp_dir/wrong-abi.log"
if bash "$verifier" "$temp_dir/multi.apk" arm64-v8a > "$temp_dir/multi.log" 2>&1; then
  echo "FAIL: APK with a second ABI was accepted as a single-ABI artifact." >&2
  exit 1
fi
grep -Fq 'lib/x86_64/' "$temp_dir/multi.log"
if bash "$verifier" "$temp_dir/no-libs.apk" arm64-v8a > "$temp_dir/no-libs.log" 2>&1; then
  echo "FAIL: APK with no native libraries was accepted." >&2
  exit 1
fi
grep -Fq 'contains no arm64-v8a native libraries' "$temp_dir/no-libs.log"
printf 'PASS: ABI verifier accepts each isolated APK and rejects mismatched, mixed, or empty ABIs.\n'
