#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$repo_root/scripts/android-debug-apk-verification.sh"

temp_dir="$(mktemp -d "${TMPDIR:-/tmp}/pr24-apk-verification-test.XXXXXX")"
trap 'rm -rf -- "$temp_dir"' EXIT

apk="$temp_dir/app-debug.apk"
empty_apk="$temp_dir/empty.apk"
apk_link="$temp_dir/app-debug-link.apk"
fake_aapt2="$temp_dir/aapt2"
fake_apksigner="$temp_dir/apksigner"
expected_package="$(node -e 'const id = require(process.argv[1]).expo?.android?.package; if (typeof id !== "string" || !id) process.exit(2); process.stdout.write(id);' "$repo_root/expo/app.json")"
valid_certificate_digest="$(printf '%064d' 0)"
export FAKE_AAPT_FAIL=0
export FAKE_AAPT_NO_PACKAGE=0
export FAKE_AAPT_BULK=0
export FAKE_SIGNER_FAIL=0
export FAKE_SIGNER_NO_DIGEST=0
export FAKE_SIGNER_BULK=0
export FAKE_CERT_DIGEST="$valid_certificate_digest"
export FAKE_PUBLIC_KEY_DIGEST="$(printf '%064d' 1)"
export FAKE_SIGNER_FORMAT=standard

printf 'fake debug APK fixture\n' > "$apk"
: > "$empty_apk"
ln -s "$apk" "$apk_link"

cat > "$fake_aapt2" <<'FAKE_AAPT2'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$#" -ne 3 || "$1" != "dump" || "$2" != "badging" ]]; then
  printf 'unexpected aapt2 arguments\n' >&2
  exit 64
fi
if [[ "${FAKE_AAPT_FAIL:-0}" == "1" ]]; then
  printf 'fake aapt2 metadata failure\n' >&2
  exit 7
fi
if [[ "${FAKE_AAPT_NO_PACKAGE:-0}" != "1" ]]; then
  printf "package: name='%s' versionCode='1' versionName='1.0'\n" \
    "${FAKE_PACKAGE:-app.animewatchplanner.rmzg3s}"
fi
if [[ "${FAKE_AAPT_BULK:-0}" == "1" ]]; then
  for ((i = 0; i < 20000; i++)); do
    printf 'application-label:%s\n' "$i"
  done
fi
FAKE_AAPT2

cat > "$fake_apksigner" <<'FAKE_APKSIGNER'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$#" -ne 4 || "$1" != "verify" || "$2" != "--verbose" || "$3" != "--print-certs" ]]; then
  printf 'unexpected apksigner arguments\n' >&2
  exit 64
fi
if [[ "${FAKE_SIGNER_FAIL:-0}" == "1" ]]; then
  printf 'fake signature verification failure\n' >&2
  exit 9
fi
if [[ "${FAKE_SIGNER_NO_DIGEST:-0}" == "1" ]]; then
  printf 'Signer #1 certificate metadata unavailable\n'
else
  case "${FAKE_SIGNER_FORMAT:-standard}" in
    standard)
      printf 'Signer #1 certificate SHA-256 digest: %s\n' \
        "${FAKE_CERT_DIGEST:-0000000000000000000000000000000000000000000000000000000000000000}"
      ;;
    whitespace-label)
      spaced_digest=""
      for ((i = 0; i < ${#FAKE_CERT_DIGEST}; i += 2)); do
        if ((i > 0)); then spaced_digest+=" : "; fi
        spaced_digest+="${FAKE_CERT_DIGEST:i:2}"
      done
      printf '  SIGNER   # 1   certificate   SHA  -  256   digest  : \t%s  \n' "$spaced_digest"
      ;;
    duplicate)
      printf 'Signer #1 certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf '  Signer # 1 certificate SHA-256 digest : %s\n' "$FAKE_CERT_DIGEST"
      ;;
    multiple)
      printf 'Signer #1 certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'Signer #2 certificate SHA-256 digest: %064d\n' 1
      ;;
    wrong-signer)
      printf 'Signer #2 certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      ;;
    wrong-label)
      printf 'Signer #1 certificate SHA-256 fingerprint: %s\n' "$FAKE_CERT_DIGEST"
      ;;
    versioned-v3)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V3.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'V3.0 Signer: public key SHA-256 digest: %s\n' "$FAKE_PUBLIC_KEY_DIGEST"
      ;;
    versioned-multischeme-same)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V2.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'V2.0 Signer: public key SHA-256 digest: %s\n' "$FAKE_PUBLIC_KEY_DIGEST"
      printf 'V3.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'V3.0 Signer: public key SHA-256 digest: %s\n' "$FAKE_PUBLIC_KEY_DIGEST"
      ;;
    versioned-public-only)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V3.0 Signer: public key SHA-256 digest: %s\n' "$FAKE_PUBLIC_KEY_DIGEST"
      ;;
    versioned-two-signers)
      printf 'Verifies\nNumber of signers: 2\n'
      printf 'V3.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'V3.0 Signer: public key SHA-256 digest: %s\n' "$FAKE_PUBLIC_KEY_DIGEST"
      ;;
    versioned-no-count)
      printf 'Verifies\n'
      printf 'V3.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      ;;
    versioned-duplicate-count)
      printf 'Verifies\nNumber of signers: 1\nNumber of signers: 1\n'
      printf 'V3.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      ;;
    versioned-conflicting-certs)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V2.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'V3.0 Signer: certificate SHA-256 digest: %064d\n' 2
      ;;
    versioned-malformed)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V3.0 Signer: certificate SHA-256 digest: malformed\n'
      printf 'V3.0 Signer: public key SHA-256 digest: %s\n' "$FAKE_PUBLIC_KEY_DIGEST"
      ;;
    versioned-empty)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V2.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'V3.0 Signer: certificate SHA-256 digest:\n'
      ;;
    mixed-versioned-legacy)
      printf 'Verifies\nNumber of signers: 1\n'
      printf 'V3.0 Signer: certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      printf 'Signer #1 certificate SHA-256 digest: %s\n' "$FAKE_CERT_DIGEST"
      ;;
    *)
      printf 'unsupported fake signer output format\n' >&2
      exit 65
      ;;
  esac
fi
if [[ "${FAKE_SIGNER_BULK:-0}" == "1" ]]; then
  for ((i = 0; i < 20000; i++)); do
    printf 'verification-detail:%s\n' "$i"
  done
fi
FAKE_APKSIGNER

chmod +x "$fake_aapt2" "$fake_apksigner"
export FAKE_PACKAGE="$expected_package"

if ! FAKE_AAPT_BULK=1 FAKE_SIGNER_BULK=1 \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"; then
  printf 'FAIL: valid fixture was rejected.\n' >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  expected_hash_output="$(sha256sum < "$apk")"
else
  expected_hash_output="$(shasum -a 256 < "$apk")"
fi
if [[ "$expected_hash_output" =~ ^([[:xdigit:]]{64})([[:space:]]|$) ]]; then
  expected_hash="${BASH_REMATCH[1],,}"
else
  printf 'FAIL: test host returned an invalid SHA-256.\n' >&2
  exit 1
fi
[[ "$PR24_APK_SHA256" == "$expected_hash" ]] || {
  printf 'FAIL: APK SHA-256 did not match the fixture.\n' >&2
  exit 1
}
[[ "$PR24_APK_SIZE_BYTES" =~ ^[0-9]+$ ]] || {
  printf 'FAIL: APK byte count was not numeric.\n' >&2
  exit 1
}
[[ "$PR24_CERT_SHA256" == "$valid_certificate_digest" ]] || {
  printf 'FAIL: certificate digest did not match the fixture.\n' >&2
  exit 1
}
if ! grep -Fq 'apk="$expo_dir/android/app/build/outputs/apk/debug/app-debug.apk"' \
  "$repo_root/scripts/build-android-debug-local-only.sh"; then
  printf 'FAIL: build script no longer points at the expected Gradle debug APK path.\n' >&2
  exit 1
fi
printf 'PASS: positive case, including large complete tool output.\n'

FAKE_SIGNER_FORMAT=whitespace-label \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
[[ "$PR24_CERT_SHA256" == "$valid_certificate_digest" ]] || {
  printf 'FAIL: spaced/case-varied certificate digest did not normalize correctly.\n' >&2
  exit 1
}
printf 'PASS: whitespace and label variation normalizes without changing the digest.\n'

observed_real_certificate_digest="7830da355bdb5e0528fb022447024f20f6dbab27b7cf0893cabea85c48207367"
observed_fixture_public_key_digest="$(printf '%064d' 1)"
FAKE_SIGNER_FORMAT=versioned-v3
FAKE_CERT_DIGEST="$observed_real_certificate_digest"
FAKE_PUBLIC_KEY_DIGEST="$observed_fixture_public_key_digest"
pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
[[ "$PR24_CERT_SHA256" == "$observed_real_certificate_digest" ]] || {
  printf 'FAIL: V3.0 fixture did not select the certificate digest.\n' >&2
  exit 1
}
[[ "$PR24_CERT_SHA256" != "$observed_fixture_public_key_digest" ]] || {
  printf 'FAIL: V3.0 fixture incorrectly selected the public-key digest.\n' >&2
  exit 1
}
printf 'PASS: exact V3.0 output selects certificate digest, not public-key digest.\n'

FAKE_SIGNER_FORMAT=versioned-multischeme-same
pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
[[ "$PR24_CERT_SHA256" == "$observed_real_certificate_digest" ]] || {
  printf 'FAIL: repeated identical certificate digest across schemes was not preserved.\n' >&2
  exit 1
}
printf 'PASS: repeated matching V2/V3 certificate digests resolve to one unique fingerprint.\n'

expect_failure() {
  local case_name="$1"
  local stage="$2"
  local status=0
  shift 2

  if "$@" > "$temp_dir/failure.log" 2>&1; then
    printf 'FAIL: %s unexpectedly succeeded.\n' "$case_name" >&2
    exit 1
  else
    status=$?
  fi
  if ((status == 0)) || ! grep -Fq "ERROR [$stage]" "$temp_dir/failure.log"; then
    printf 'FAIL: %s did not report stage %s (status %s).\n' "$case_name" "$stage" "$status" >&2
    cat "$temp_dir/failure.log" >&2
    exit 1
  fi
  printf 'PASS: negative case, %s reports [%s].\n' "$case_name" "$stage"
}

expect_failure "missing APK" "apk-path" \
  pr24_verify_debug_apk "$temp_dir/missing.apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
expect_failure "empty APK" "apk-size" \
  pr24_verify_debug_apk "$empty_apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
expect_failure "APK symlink" "apk-path" \
  pr24_verify_debug_apk "$apk_link" "$expected_package" "$fake_aapt2" "$fake_apksigner"
expect_failure "invalid expected package" "package-config" \
  pr24_verify_debug_apk "$apk" "not-a-package" "$fake_aapt2" "$fake_apksigner"

FAKE_PACKAGE="com.example.wrong"
expect_failure "package mismatch" "package-id" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
FAKE_PACKAGE="$expected_package"

FAKE_AAPT_NO_PACKAGE=1
expect_failure "missing package metadata" "package-id" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
FAKE_AAPT_NO_PACKAGE=0

FAKE_AAPT_FAIL=1
expect_failure "aapt2 failure" "aapt2" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
FAKE_AAPT_FAIL=0

FAKE_SIGNER_FAIL=1
expect_failure "signature verification failure" "apksigner" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
FAKE_SIGNER_FAIL=0

FAKE_SIGNER_NO_DIGEST=1
expect_failure "missing certificate fingerprint" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
FAKE_SIGNER_NO_DIGEST=0

FAKE_CERT_DIGEST="not-a-digest"
expect_failure "malformed certificate fingerprint" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
FAKE_CERT_DIGEST="$valid_certificate_digest"

FAKE_SIGNER_FORMAT=duplicate
expect_failure "duplicate fingerprint lines" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
grep -Fq 'Signer # 1 certificate SHA-256 digest :' "$temp_dir/failure.log" || {
  printf 'FAIL: ambiguous fingerprint diagnostics did not include public apksigner output.\n' >&2
  exit 1
}

FAKE_SIGNER_FORMAT=multiple
expect_failure "multiple signer fingerprints" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
grep -Fq 'Signer #2 certificate SHA-256 digest:' "$temp_dir/failure.log" || {
  printf 'FAIL: multiple-signer diagnostics omitted the second public fingerprint.\n' >&2
  exit 1
}

FAKE_SIGNER_FORMAT=wrong-signer
expect_failure "unexpected signer number" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=wrong-label
expect_failure "unrecognized fingerprint label" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
grep -Fq 'certificate SHA-256 fingerprint:' "$temp_dir/failure.log" || {
  printf 'FAIL: unrecognized-label diagnostics omitted captured apksigner output.\n' >&2
  exit 1
}

FAKE_CERT_DIGEST="$observed_real_certificate_digest"
FAKE_PUBLIC_KEY_DIGEST="$observed_fixture_public_key_digest"
FAKE_SIGNER_FORMAT=versioned-two-signers
expect_failure "versioned output with multiple real signers" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=versioned-no-count
expect_failure "versioned output without signer count" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=versioned-duplicate-count
expect_failure "duplicate versioned signer counts" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=versioned-public-only
expect_failure "public-key digest without certificate digest" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"
grep -Fq 'public key SHA-256 digest:' "$temp_dir/failure.log" || {
  printf 'FAIL: public-key-only diagnostics omitted the captured public digest.\n' >&2
  exit 1
}

FAKE_SIGNER_FORMAT=versioned-conflicting-certs
expect_failure "conflicting versioned certificate fingerprints" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=versioned-malformed
expect_failure "malformed versioned certificate fingerprint" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=versioned-empty
expect_failure "empty versioned certificate fingerprint" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_SIGNER_FORMAT=mixed-versioned-legacy
expect_failure "mixed versioned and legacy formats" "certificate-digest" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$fake_aapt2" "$fake_apksigner"

FAKE_CERT_DIGEST="$valid_certificate_digest"
FAKE_PUBLIC_KEY_DIGEST="$(printf '%064d' 1)"
FAKE_SIGNER_FORMAT=standard

expect_failure "missing aapt2 executable" "aapt2" \
  pr24_verify_debug_apk "$apk" "$expected_package" "$temp_dir/no-aapt2" "$fake_apksigner"

printf 'All post-build APK verification cases passed without compiling an APK.\n'
