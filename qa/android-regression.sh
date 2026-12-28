#!/usr/bin/env bash
# Requires one disposable CI emulator; never connects to a person's phone.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
apk="$(realpath "${1:?APK required}")"
mode="${2:?fixture, candidate or emulator}"
[[ "$mode" == fixture || "$mode" == candidate || "$mode" == emulator ]]
evidence="$root/qa-results/android"
mkdir -p "$evidence"
export ANDROID_AVD_HOME="$RUNNER_TEMP/awp-avd"
mkdir -p "$ANDROID_AVD_HOME"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
test -c /dev/kvm
sudo chgrp "$(id -gn)" /dev/kvm
sudo chmod g+rw /dev/kvm
test -w /dev/kvm
sdkmanager --install "platform-tools" "emulator" "system-images;android-35;google_apis;x86_64"
avdmanager create avd --force --name awp-qa --package "system-images;android-35;google_apis;x86_64" <<< no
emulator -avd awp-qa -port 5554 -memory 3072 -cores 2 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -accel on -wipe-data > "$evidence/emulator.log" 2>&1 &
emulator_pid=$!
export ANDROID_SERIAL=emulator-5554
fixture_pid=""
cleanup(){
  local status=$?
  trap - EXIT
  adb -s "$ANDROID_SERIAL" logcat -d -t 1500 AndroidRuntime:E ReactNativeJS:W '*:S' > "$evidence/app-logcat.txt" 2>&1 || true
  adb -s "$ANDROID_SERIAL" exec-out screencap -p > "$evidence/final-screen.png" 2>/dev/null || true
  adb -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || kill "$emulator_pid" 2>/dev/null || true
  if [[ -n "$fixture_pid" ]]; then kill "$fixture_pid" 2>/dev/null || true; fi
  exit "$status"
}
trap cleanup EXIT
booted=0
for i in $(seq 1 100); do
  kill -0 "$emulator_pid" || exit 1
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" == 1 ]]; then booted=1; break; fi
  sleep 3
done
test "$booted" = 1
adb shell wm dismiss-keyguard
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell getprop ro.product.cpu.abi | grep -q x86_64
# Never silently treat ARM-only as tested on x86. Candidate must include both.
python3 - "$apk" "$mode" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    names = z.namelist()
    for abi in (["x86_64","arm64-v8a"] if sys.argv[2]=="candidate" else ["x86_64"]):
        assert any(n.startswith("lib/"+abi+"/") and n.endswith(".so") for n in names), "Missing native ABI "+abi
    assert "assets/index.android.bundle" in names, "Missing standalone bundle"
PY
sha256sum "$apk" > "$evidence/candidate-sha256.txt"
tools="$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)"
# An unsigned candidate is signed on a disposable copy, never with release credentials.
install_apk="$apk"
if ! "$tools/apksigner" verify "$apk" >/dev/null 2>&1; then
  key="$RUNNER_TEMP/qa-install.jks"
  keytool -genkeypair -keystore "$key" -storepass test-only -keypass test-only -alias qa -dname CN=QA -keyalg RSA -keysize 2048 -validity 1 -noprompt >/dev/null 2>&1
  install_apk="$RUNNER_TEMP/qa-install.apk"
  "$tools/zipalign" -P 16 -f 4 "$apk" "$install_apk"
  "$tools/apksigner" sign --ks "$key" --ks-key-alias qa --ks-pass pass:test-only --key-pass pass:test-only "$install_apk"
fi
"$tools/apksigner" verify "$install_apk"
adb install "$install_apk" | tee "$evidence/install.txt"
grep -q Success "$evidence/install.txt"
adb logcat -c
if [[ "$mode" == fixture ]]; then
  node "$root/qa/fixture-server.mjs" > "$evidence/fixture.log" 2>&1 &
  fixture_pid=$!
  for i in $(seq 1 30); do curl -fsS http://127.0.0.1:4174/healthz >/dev/null && break; sleep 1; done
  curl -fsS http://127.0.0.1:4174/healthz >/dev/null
  adb reverse tcp:4174 tcp:4174
fi
# Give Android a moment to settle after install and port forwarding; Maestro needs a live ADB transport.
for i in $(seq 1 15); do
  if [[ "$(adb -s "$ANDROID_SERIAL" get-state 2>/dev/null || true)" == device && "$(adb -s "$ANDROID_SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d "\\r" || true)" == 1 ]]; then break; fi
  adb reconnect offline >/dev/null 2>&1 || true
  sleep 2
done
adb -s "$ANDROID_SERIAL" get-state | grep -qx device
adb -s "$ANDROID_SERIAL" shell getprop sys.boot_completed | tr -d "\\r" | grep -qx 1
cd "$evidence"
maestro test --format junit --output "$evidence/junit.xml" --debug-output "$evidence/debug" "$root/qa/maestro/guest-regression.yaml" 2>&1 | tee "$evidence/maestro.log"
test -s "$evidence/junit.xml"
# Capture only app/runtime warnings for review; no Google login or personal credentials are used.
adb logcat -d -t 1500 AndroidRuntime:E ReactNativeJS:W '*:S' > "$evidence/app-logcat.txt"
if grep -E 'FATAL EXCEPTION|ReactNativeJS.*(Unhandled JS Exception|Invariant Violation)' "$evidence/app-logcat.txt"; then
  echo "Critical runtime error" >&2; exit 1
fi
