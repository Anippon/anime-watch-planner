#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
sdk_root="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
build_tools="${sdk_root}/build-tools/37.0.0"
aapt2="$build_tools/aapt2"
apksigner="$build_tools/apksigner"

if [[ -z "$sdk_root" || ! -x "$aapt2" || ! -x "$apksigner" ]]; then
  echo "Android Build Tools 37.0.0 aapt2/apksigner are required for this diagnostic." >&2
  exit 2
fi

android_jar=""
while IFS= read -r candidate; do
  android_jar="$candidate"
done < <(find "$sdk_root/platforms" -maxdepth 2 -type f -name android.jar -print | sort -V)
if [[ -z "$android_jar" ]]; then
  echo "No Android platform android.jar was found for the minimal APK fixture." >&2
  exit 2
fi

temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/pr24-apksigner-real.XXXXXX")"
trap 'rm -rf -- "$temp_dir"' EXIT

readonly test_package="app.example.pr24digestcheck"
readonly keystore="$temp_dir/temporary-test-key.p12"
readonly unsigned_apk="$temp_dir/pr24-digest-check-unsigned.apk"
readonly signed_apk="$temp_dir/pr24-digest-check-signed.apk"

key_password="$(od -An -N24 -tx1 /dev/urandom | tr -d '[:space:]')"
if [[ ! "$key_password" =~ ^[[:xdigit:]]{48}$ ]]; then
  echo "Could not generate a temporary password for the disposable test key." >&2
  exit 1
fi

cat > "$temp_dir/AndroidManifest.xml" <<'MANIFEST'
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="app.example.pr24digestcheck">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="35" />
    <application android:label="PR24 apksigner diagnostic" />
</manifest>
MANIFEST

echo "Using Android Build Tools 37.0.0 at $build_tools"
"$aapt2" version
"$apksigner" version
"$aapt2" link \
  --manifest "$temp_dir/AndroidManifest.xml" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  -I "$android_jar" \
  -o "$unsigned_apk"

"$aapt2" dump badging "$unsigned_apk" | grep -Fq "package: name='$test_package' "

keytool -genkeypair -noprompt \
  -storetype PKCS12 \
  -keystore "$keystore" \
  -storepass "$key_password" \
  -keypass "$key_password" \
  -alias pr24-temporary-diagnostic \
  -keyalg RSA \
  -keysize 2048 \
  -validity 2 \
  -dname "CN=PR24 Temporary Diagnostic"

"$apksigner" sign \
  --ks "$keystore" \
  --ks-key-alias pr24-temporary-diagnostic \
  --ks-pass "pass:$key_password" \
  --key-pass "pass:$key_password" \
  --out "$signed_apk" \
  "$unsigned_apk"

echo "Public certificate output from real Build Tools 37 apksigner:"
"$apksigner" verify --verbose --print-certs "$signed_apk" 2>&1 | tee "$temp_dir/public-certificate-output.txt"

source "$repo_root/scripts/android-debug-apk-verification.sh"
if ! pr24_verify_debug_apk "$signed_apk" "$test_package" "$aapt2" "$apksigner"; then
  echo "The helper rejected the real Build Tools 37 certificate output; diagnostic follows." >&2
  cat "$temp_dir/public-certificate-output.txt" >&2
  exit 1
fi
if [[ ! "$PR24_CERT_SHA256" =~ ^[[:xdigit:]]{64}$ ]]; then
  echo "The helper did not return exactly one normalized 64-digit SHA-256 fingerprint." >&2
  exit 1
fi

printf 'PASS: Build Tools 37 parsed one real temporary certificate: %s\n' "$PR24_CERT_SHA256"
echo "The temporary keystore and signed APK are removed on exit; no artifact is uploaded."
