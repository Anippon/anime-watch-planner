#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
expo_dir="$repo_root/expo"
sdk_root="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"

if [[ -e "$expo_dir/android" ]]; then
  echo "Refusing to overwrite expo/android. Back up or move the existing native project yourself, then retry." >&2
  exit 2
fi

for command_name in bun node java; do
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
  cp "$package_json_backup" "$expo_dir/package.json"
  rm -rf "$temp_dir"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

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
run_clean() {
  env -i "${safe_env[@]}" "$@"
}

cd "$expo_dir"
run_clean bun install --frozen-lockfile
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

run_clean "$expo_dir/android/gradlew" -p "$expo_dir/android" assembleDebug --no-daemon

apk="$expo_dir/android/app/build/outputs/apk/debug/app-debug.apk"
test -s "$apk"
tools="$sdk_root/build-tools/37.0.0"
"$tools/aapt2" dump badging "$apk" | grep -q "^package: name='app.animewatchplanner.rmzg3s' "
signature="$("$tools/apksigner" verify --verbose --print-certs "$apk")"
cert_sha256="$(printf '%s\n' "$signature" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p' | head -n1)"
test -n "$cert_sha256"
if command -v sha256sum >/dev/null 2>&1; then
  apk_sha256="$(sha256sum "$apk" | cut -d' ' -f1)"
else
  apk_sha256="$(shasum -a 256 "$apk" | cut -d' ' -f1)"
fi
apk_size="$(wc -c < "$apk" | tr -d '[:space:]')"

summary_file="$temp_dir/summary.md"
{
  echo "## LOCAL-ONLY debug APK"
  echo "- Package: app.animewatchplanner.rmzg3s"
  echo "- Size: ${apk_size} bytes"
  echo "- APK SHA-256: ${apk_sha256}"
  echo "- Debug certificate SHA-256: ${cert_sha256}"
  echo "- Lovable sign-in and backend are deliberately unconfigured in this local-only build."
  echo "- No release signing or artifact upload was performed."
  echo "- Local APK path: \`$apk\`"
} > "$summary_file"
cat "$summary_file"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  cat "$summary_file" >> "$GITHUB_STEP_SUMMARY"
fi
