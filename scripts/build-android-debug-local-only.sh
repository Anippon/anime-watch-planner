#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
expo_dir="$repo_root/expo"
sdk_root="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
verification_helper="$repo_root/scripts/android-debug-apk-verification.sh"
abi_verifier="$repo_root/scripts/verify-pr24-arm64-apk-abis.sh"

if [[ ! -f "$verification_helper" || ! -f "$abi_verifier" ]]; then
  echo "ERROR [verification-helper]: missing APK verification helper or ABI verifier." >&2
  exit 2
fi
source "$verification_helper"

# Connected builds are opt-in; the default remains an isolated diagnostic.
lovable_mode="${AWP_REQUIRE_LOVABLE_CONFIG:-0}"
lovable_vars=(
  EXPO_PUBLIC_LOVABLE_API_URL
  EXPO_PUBLIC_LOVABLE_AUTH_ISSUER
  EXPO_PUBLIC_LOVABLE_AUTH_CLIENT_ID
  EXPO_PUBLIC_LOVABLE_AUTH_BACKEND_AUDIENCE
)
case "$lovable_mode" in
  0) ;;
  1)
    for name in "${lovable_vars[@]}"; do
      if [[ -z "${!name:-}" || "${!name}" =~ [[:space:]] ]]; then
        printf 'ERROR [lovable-config]: missing or malformed %s\n' "$name" >&2
        exit 2
      fi
    done
    for name in EXPO_PUBLIC_LOVABLE_API_URL EXPO_PUBLIC_LOVABLE_AUTH_ISSUER EXPO_PUBLIC_LOVABLE_AUTH_BACKEND_AUDIENCE; do
      if [[ "${!name}" != https://* ]]; then
        printf 'ERROR [lovable-config]: %s must use HTTPS\n' "$name" >&2
        exit 2
      fi
    done
    echo "OK [lovable-config]: four required public values supplied."
    ;;
  *) echo "ERROR [lovable-config]: invalid AWP_REQUIRE_LOVABLE_CONFIG" >&2; exit 2 ;;
esac

if [[ -e "$expo_dir/android" ]]; then
  echo "Refusing to overwrite expo/android. Back up or move the existing native project yourself, then retry." >&2
  exit 2
fi

for command_name in bun node java python3; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Missing required local tool: $command_name" >&2
    exit 2
  fi
done

if [[ -z "$sdk_root" ]]; then
  echo "Set ANDROID_HOME or ANDROID_SDK_ROOT to an installed Android SDK." >&2
  exit 2
fi

java_version="$(java -version 2>&1 | sed -n '1s/.*version "\([^"]*\)".*/\1/p')"
if [[ "${java_version%%.*}" != "17" ]]; then
  echo "This build requires Java 17; detected ${java_version:-unknown}." >&2
  exit 2
fi

required_paths=(
  "platforms/android-36"
  "platforms/android-37.0"
  "build-tools/37.0.0"
  "ndk/27.1.12297006"
  "cmake/3.22.1"
)
missing=()
for path in "${required_paths[@]}"; do
  [[ -d "$sdk_root/$path" ]] || missing+=("$path")
done
if ((${#missing[@]})); then
  printf 'Android SDK packages are missing: %s\n' "${missing[*]}" >&2
  printf 'Install them with Android Studio SDK Manager or:\n  %s\n' \
    "\"$sdk_root/cmdline-tools/latest/bin/sdkmanager\" \"platforms;android-36\" \"platforms;android-37.0\" \"build-tools;37.0.0\" \"ndk;27.1.12297006\" \"cmake;3.22.1\"" >&2
  exit 2
fi

temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/awp-debug-local.XXXXXX")"
mkdir -p "$temp_dir/home"
package_json_backup="$temp_dir/expo-package.json"
cp "$expo_dir/package.json" "$package_json_backup"

cleanup() {
  local original_status=$?
  local cleanup_failed=0
  trap - EXIT

  if ! cp -- "$package_json_backup" "$expo_dir/package.json"; then
    printf 'ERROR [cleanup-restore]: could not restore %s; backup retained at %s\n' \
      "$expo_dir/package.json" "$package_json_backup" >&2
    cleanup_failed=1
  else
    if ! rm -rf -- "$temp_dir"; then
      printf 'ERROR [cleanup-temp]: could not remove temporary directory %s\n' "$temp_dir" >&2
      cleanup_failed=1
    fi
  fi

  if ((cleanup_failed)); then
    exit 1
  fi
  exit "$original_status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# OTA is enabled by default for every native build, using the public certificate in expo/.
ota_mode=1
ota_url="${AWP_OTA_URL:-https://awp-ota.mgs-metal-gear-solid.workers.dev}"
ota_cert="${AWP_OTA_CERTIFICATE:-$expo_dir/ota-codesign-cert.pem}"
if [[ ! "$ota_url" =~ ^https://[A-Za-z0-9.-]+(/[A-Za-z0-9._~/-]*)?$ ]]; then
  echo "ERROR [ota-config]: AWP_OTA_URL must be an https URL without query, credentials or spaces." >&2
  exit 2
fi
if [[ "$ota_cert" != /* || -L "$ota_cert" || ! -f "$ota_cert" ]]; then
  echo "ERROR [ota-config]: AWP_OTA_CERTIFICATE must be the absolute path of an existing regular file." >&2
  exit 2
fi
if grep -q 'PRIVATE KEY' "$ota_cert" || ! grep -q -- '-----BEGIN CERTIFICATE-----' "$ota_cert"; then
  echo "ERROR [ota-config]: AWP_OTA_CERTIFICATE must be a PEM public certificate and must not contain a private key." >&2
  exit 2
fi
node "$repo_root/scripts/ota-certificate.mjs" "$ota_cert"
java "$repo_root/scripts/VerifyOtaCertificate.java" "$ota_cert"
if [[ -n "${AWP_VERSION_CODE:-}" && ! "$AWP_VERSION_CODE" =~ ^[1-9][0-9]{0,8}$ ]]; then
  echo "ERROR [version-config]: AWP_VERSION_CODE must be a positive integer." >&2
  exit 2
fi
if [[ -n "${AWP_VERSION_NAME:-}" && ! "$AWP_VERSION_NAME" =~ ^[0-9]+(\.[0-9]+){1,2}$ ]]; then
  echo "ERROR [version-config]: AWP_VERSION_NAME must look like 1.2 or 1.2.3." >&2
  exit 2
fi

safe_env=(
  "PATH=$PATH"
  "HOME=$temp_dir/home"
  "TMPDIR=$temp_dir"
  "ANDROID_HOME=$sdk_root"
  "ANDROID_SDK_ROOT=$sdk_root"
  "EXPO_NO_DOTENV=1"
  "CI=1"
)
if [[ -n "${JAVA_HOME:-}" ]]; then
  safe_env+=("JAVA_HOME=$JAVA_HOME")
fi
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  safe_env+=("GITHUB_STEP_SUMMARY=$GITHUB_STEP_SUMMARY")
fi
if [[ "$lovable_mode" == "1" ]]; then
  for name in "${lovable_vars[@]}"; do
    safe_env+=("$name=${!name}")
  done
fi
# app.config.js embeds OTA in every native build using the validated public endpoint and certificate.
safe_env+=("AWP_OTA_URL=$ota_url" "AWP_OTA_CERTIFICATE=$ota_cert")
if [[ -n "${EXPO_PUBLIC_UPDATE_PUBLIC_KEY:-}" ]]; then
  if [[ ! "${EXPO_PUBLIC_UPDATE_PUBLIC_KEY}" =~ ^[A-Za-z0-9+/]{43}=$ ]]; then
    echo "ERROR [apk-update-key]: invalid Ed25519 public key format." >&2
    exit 2
  fi
  safe_env+=("EXPO_PUBLIC_UPDATE_PUBLIC_KEY=$EXPO_PUBLIC_UPDATE_PUBLIC_KEY")
fi
for name in AWP_VERSION_CODE AWP_VERSION_NAME; do
  if [[ -n "${!name:-}" ]]; then
    safe_env+=("$name=${!name}")
  fi
done
run_clean() {
  env -i "${safe_env[@]}" "$@"
}

cd "$expo_dir"
if expected_package_output="$(run_clean node -e 'const id = require("./app.json").expo?.android?.package; if (typeof id !== "string" || !id) process.exit(2); process.stdout.write(id);' 2>&1)"; then
  expected_package="$expected_package_output"
else
  expected_package_status=$?
  printf 'ERROR [package-config]: could not read android.package from expo/app.json (exit %s).\n%s\n' \
    "$expected_package_status" "$expected_package_output" >&2
  exit 2
fi
if [[ ! "$expected_package" =~ ^[A-Za-z][A-Za-z0-9_]*([.][A-Za-z][A-Za-z0-9_]*)+$ ]]; then
  printf 'ERROR [package-config]: expo/app.json contains an invalid Android package ID: %s\n' \
    "$expected_package" >&2
  exit 2
fi
run_clean bun install --frozen-lockfile
if [[ "${AWP_PREFLIGHT_TYPES:-0}" == "1" ]]; then
  echo "Validating native and web Expo types before starting Gradle"
  run_clean bun run typecheck
fi
react_native_architecture_sources=(
  "$expo_dir/node_modules/react-native/ReactAndroid/build.gradle.kts"
  "$expo_dir/node_modules/react-native/ReactAndroid/hermes-engine/build.gradle.kts"
)
for gradle_source in "${react_native_architecture_sources[@]}"; do
  if [[ ! -f "$gradle_source" ]] || ! grep -Fq 'project.properties["reactNativeArchitectures"]' "$gradle_source"; then
    printf 'ERROR [abi-config]: installed React Native does not expose reactNativeArchitectures in %s\n' \
      "$gradle_source" >&2
    exit 2
  fi
done
printf 'OK [abi-config]: installed React Native and Hermes honor reactNativeArchitectures.\n'

run_clean ./node_modules/.bin/expo prebuild --platform android --no-install

wrapper="$expo_dir/android/gradle/wrapper/gradle-wrapper.properties"
expected_distribution='distributionUrl=https\://services.gradle.org/distributions/gradle-9.4.1-bin.zip'
expected_checksum='distributionSha256Sum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb'
grep -Fqx "$expected_distribution" "$wrapper" || {
  echo "Expo generated an unexpected Gradle wrapper version; refusing to continue." >&2
  exit 2
}
if grep -q '^distributionSha256Sum=' "$wrapper"; then
  grep -Fqx "$expected_checksum" "$wrapper" || {
    echo "Gradle wrapper checksum differs from the pinned distribution." >&2
    exit 2
  }
else
  printf '%s\n' "$expected_checksum" >> "$wrapper"
fi

# Use the exact prebuild debug signing configuration, but a non-debuggable
# release variant so React Native embeds its JS bundle and Expo skips dev launcher.
run_clean "$expo_dir/android/gradlew" -p "$expo_dir/android" :app:signingReport --no-daemon > "$temp_dir/signing-report.txt"
python3 - "$temp_dir/signing-report.txt" <<'PY'
import re, sys
s=open(sys.argv[1]).read()
expected="fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c"
for variant in ("debug","release"):
    m=re.search(r"(?im)^Variant: "+variant+r"\s*$([\s\S]*?)(?=^Variant:|^----------|\Z)",s)
    if not m: raise SystemExit("Missing signing report variant "+variant)
    d=re.search(r"(?im)^SHA-256:\s*([0-9a-f:]+)",m.group(1))
    if not d or d.group(1).replace(":","").lower()!=expected:
        raise SystemExit("Signing fingerprint mismatch for "+variant)
print("OK: both variants match previous installed APK certificate")
PY
run_clean "$expo_dir/android/gradlew" -p "$expo_dir/android" \
  -PreactNativeArchitectures=arm64-v8a assembleRelease --no-daemon
release_apk="$expo_dir/android/app/build/outputs/apk/release/app-release.apk"
run_clean python3 - "$release_apk" "$lovable_mode" "$ota_mode" "$temp_dir/ota-runtime.txt" "$temp_dir/ota-embedded-cert.pem" <<'PY'
import os, re, ssl, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    bundles = [i for i in z.infolist() if i.filename == "assets/index.android.bundle" and i.file_size > 10000]
    if len(bundles) != 1:
        raise SystemExit("Missing or ambiguous embedded React Native JS bundle")
    bundle = z.read(bundles[0])
    print("OK: embedded JS bundle", len(bundle), "bytes")
    names = z.namelist()
    if sys.argv[3] == "1":
        # expo-updates writes the native fingerprint here; an update must be published for exactly this value.
        if "assets/fingerprint" not in names:
            raise SystemExit("OTA requested but the APK carries no runtime fingerprint")
        runtime = z.read("assets/fingerprint").decode("ascii", "strict").strip()
        if not re.fullmatch(r"[0-9a-f]{32,64}", runtime):
            raise SystemExit("Unexpected OTA runtime fingerprint format")
        url = os.environ["AWP_OTA_URL"]
        manifest = z.read("AndroidManifest.xml")
        if url.encode("utf-8") not in manifest and url.encode("utf-16-le") not in manifest:
            raise SystemExit("OTA URL is not present in the compiled AndroidManifest")
        # Inspect the actual compiled native manifest, not just app.config.js.
        # Android binary XML stores PEM strings in a UTF-8 or UTF-16 string pool.
        begin, end = "-----BEGIN CERTIFICATE-----", "-----END CERTIFICATE-----"
        candidates = []
        for encoding in ("utf-8", "utf-16-le"):
            start = manifest.find(begin.encode(encoding))
            if start >= 0:
                finish = manifest.find(end.encode(encoding), start)
                if finish >= 0:
                    candidates.append(manifest[start:finish + len(end.encode(encoding))].decode(encoding))
        expected = ssl.PEM_cert_to_DER_cert(open(os.environ["AWP_OTA_CERTIFICATE"]).read())
        if len(candidates) != 1 or ssl.PEM_cert_to_DER_cert(candidates[0]) != expected:
            raise SystemExit("Compiled AndroidManifest OTA certificate does not match the verified certificate")
        with open(sys.argv[5], "w") as out:
            out.write(candidates[0] + "\n")
        with open(sys.argv[4], "w") as out:
            out.write(runtime)
        print("OK [ota-config]: update URL embedded; runtime", runtime)
    if sys.argv[2] == "1":
        for name in ("EXPO_PUBLIC_LOVABLE_API_URL", "EXPO_PUBLIC_LOVABLE_AUTH_ISSUER",
                     "EXPO_PUBLIC_LOVABLE_AUTH_CLIENT_ID", "EXPO_PUBLIC_LOVABLE_AUTH_BACKEND_AUDIENCE"):
            value = os.environ.get(name, "")
            if not value or value.encode("utf-8") not in bundle:
                raise SystemExit("Missing compiled Lovable configuration: " + name)
            print("OK [embedded-config]:", name)
PY
java "$repo_root/scripts/VerifyOtaCertificate.java" "$temp_dir/ota-embedded-cert.pem" "$ota_cert"
mkdir -p "$expo_dir/android/app/build/outputs/apk/debug"
cp "$release_apk" "$expo_dir/android/app/build/outputs/apk/debug/app-debug.apk"

apk="$expo_dir/android/app/build/outputs/apk/debug/app-debug.apk"
tools="$sdk_root/build-tools/37.0.0"
if ! bash "$abi_verifier" "$apk"; then
  exit 1
fi
if ! pr24_verify_debug_apk "$apk" "$expected_package" "$tools/aapt2" "$tools/apksigner"; then
  exit 1
fi
apk_sha256="$PR24_APK_SHA256"
cert_sha256="$PR24_CERT_SHA256"
apk_size="$PR24_APK_SIZE_BYTES"
[[ "$cert_sha256" == "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c" ]] || { echo "Unexpected final certificate"; exit 1; }

ota_runtime=""
if [[ "$ota_mode" == "1" ]]; then
  ota_runtime="$(cat "$temp_dir/ota-runtime.txt")"
fi
summary_file="$temp_dir/summary.md"
if ! {
  if [[ "$lovable_mode" == "1" ]]; then
    printf '%s\n' "## Connected standalone APK (existing debug signing)"
  else
    printf '%s\n' "## LOCAL-ONLY standalone APK (debug signing)"
  fi
  printf '%s\n' "- Package: ${expected_package}"
  printf '%s\n' "- Native ABI: arm64-v8a only"
  printf '%s\n' "- Size: ${apk_size} bytes"
  printf '%s\n' "- APK SHA-256: ${apk_sha256}"
  printf '%s\n' "- Debug certificate SHA-256: ${cert_sha256}"
  if [[ "$ota_mode" == "1" ]]; then
    printf '%s\n' "- OTA enabled (signed updates only). Runtime version for publishing: ${ota_runtime}"
  else
    printf '%s\n' "- OTA disabled in this build (AWP_OTA_URL / AWP_OTA_CERTIFICATE not provided)."
  fi
  if [[ "$lovable_mode" == "1" ]]; then
    printf '%s\n' "- All four Lovable public build values verified in embedded JS; actual Google sign-in and sync still require Android testing."
  else
    printf '%s\n' "- Lovable sign-in and backend are deliberately unconfigured in this local-only build."
  fi
  printf '%s\n' "- Release variant with existing debug certificate; workflow uploads only this APK when under the size cap."
  printf '%s\n' "- Local APK path: \`$apk\`"
} > "$summary_file"; then
  printf 'ERROR [summary-write]: could not create summary file %s\n' "$summary_file" >&2
  exit 1
fi
if ! cat "$summary_file"; then
  printf 'ERROR [summary-output]: could not print summary file %s\n' "$summary_file" >&2
  exit 1
fi
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  if ! cat "$summary_file" >> "$GITHUB_STEP_SUMMARY"; then
    printf 'ERROR [summary-output]: could not append to GITHUB_STEP_SUMMARY.\n' >&2
    exit 1
  fi
fi

