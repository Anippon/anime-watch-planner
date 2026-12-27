# Sourceable verification helpers for the PR24 local-only debug APK.
# Call pr24_verify_debug_apk with APK, expected package, aapt2, and apksigner paths.

_pr24_apk_error() {
  printf 'ERROR [%s]: %s\n' "$1" "$2" >&2
}

_pr24_apk_error_output() {
  local stage="$1"
  local message="$2"
  local status="$3"
  local output="$4"

  printf 'ERROR [%s]: %s (exit %s)\n' "$stage" "$message" "$status" >&2
  if [[ -n "$output" ]]; then
    printf 'Captured %s output:\n%s\n' "$stage" "$output" >&2
  fi
}

pr24_verify_debug_apk() {
  if (($# != 4)); then
    _pr24_apk_error "arguments" "Expected APK path, package ID, aapt2 path, and apksigner path."
    return 1
  fi

  local apk_path="$1"
  local expected_package="$2"
  local aapt2_path="$3"
  local apksigner_path="$4"
  local badging_output=""
  local badging_status=0
  local line=""
  local package_prefix="package: name='"
  local package_tail=""
  local actual_package=""
  local signature_output=""
  local signature_status=0
  local certificate_prefix="Signer #1 certificate SHA-256 digest: "
  local certificate_digest=""
  local hash_output=""
  local hash_status=0
  local apk_size_output=""
  local apk_size=""

  PR24_APK_SHA256=""
  PR24_APK_SIZE_BYTES=""
  PR24_CERT_SHA256=""
  PR24_APK_PACKAGE=""

  if [[ -L "$apk_path" ]]; then
    _pr24_apk_error "apk-path" "APK output must not be a symlink: $apk_path"
    return 1
  fi
  if [[ ! -e "$apk_path" ]]; then
    _pr24_apk_error "apk-path" "Expected debug APK does not exist: $apk_path"
    return 1
  fi
  if [[ ! -f "$apk_path" ]]; then
    _pr24_apk_error "apk-path" "Expected debug APK is not a regular file: $apk_path"
    return 1
  fi
  if [[ ! -s "$apk_path" ]]; then
    _pr24_apk_error "apk-size" "Debug APK exists but is empty: $apk_path"
    return 1
  fi

  if [[ ! "$expected_package" =~ ^[A-Za-z][A-Za-z0-9_]*([.][A-Za-z][A-Za-z0-9_]*)+$ ]]; then
    _pr24_apk_error "package-config" "Expected package ID is missing or invalid."
    return 1
  fi
  if [[ ! -x "$aapt2_path" ]]; then
    _pr24_apk_error "aapt2" "aapt2 is missing or not executable: $aapt2_path"
    return 1
  fi
  if [[ ! -x "$apksigner_path" ]]; then
    _pr24_apk_error "apksigner" "apksigner is missing or not executable: $apksigner_path"
    return 1
  fi

  if badging_output="$("$aapt2_path" dump badging "$apk_path" 2>&1)"; then
    :
  else
    badging_status=$?
    _pr24_apk_error_output "aapt2" "Could not read APK package metadata." "$badging_status" "$badging_output"
    return 1
  fi

  while IFS= read -r line; do
    if [[ "$line" == "$package_prefix"* ]]; then
      package_tail="${line#"$package_prefix"}"
      actual_package="${package_tail%%\'*}"
      break
    fi
  done <<< "$badging_output"

  if [[ -z "$actual_package" ]]; then
    _pr24_apk_error "package-id" "aapt2 output did not contain a package name."
    return 1
  fi
  if [[ "$actual_package" != "$expected_package" ]]; then
    _pr24_apk_error "package-id" "APK package mismatch: expected '$expected_package', got '$actual_package'."
    return 1
  fi
  printf 'OK [package-id]: APK package matches %s.\n' "$expected_package"

  if signature_output="$("$apksigner_path" verify --verbose --print-certs "$apk_path" 2>&1)"; then
    :
  else
    signature_status=$?
    _pr24_apk_error_output "apksigner" "APK signature verification failed." "$signature_status" "$signature_output"
    return 1
  fi

  while IFS= read -r line; do
    if [[ "$line" == "$certificate_prefix"* ]]; then
      certificate_digest="${line#"$certificate_prefix"}"
      certificate_digest="${certificate_digest//:/}"
      certificate_digest="${certificate_digest//[[:space:]]/}"
      certificate_digest="${certificate_digest,,}"
      break
    fi
  done <<< "$signature_output"

  if [[ ! "$certificate_digest" =~ ^[[:xdigit:]]{64}$ ]]; then
    _pr24_apk_error "certificate-digest" "apksigner did not return a valid 64-digit SHA-256 certificate fingerprint."
    return 1
  fi

  if command -v sha256sum >/dev/null 2>&1; then
    if hash_output="$(sha256sum < "$apk_path" 2>&1)"; then
      :
    else
      hash_status=$?
      _pr24_apk_error_output "apk-sha256" "Could not calculate the APK SHA-256." "$hash_status" "$hash_output"
      return 1
    fi
  elif command -v shasum >/dev/null 2>&1; then
    if hash_output="$(shasum -a 256 < "$apk_path" 2>&1)"; then
      :
    else
      hash_status=$?
      _pr24_apk_error_output "apk-sha256" "Could not calculate the APK SHA-256." "$hash_status" "$hash_output"
      return 1
    fi
  else
    _pr24_apk_error "apk-sha256" "Neither sha256sum nor shasum is available."
    return 1
  fi

  if [[ "$hash_output" =~ ^([[:xdigit:]]{64})([[:space:]]|$) ]]; then
    PR24_APK_SHA256="${BASH_REMATCH[1],,}"
  else
    _pr24_apk_error "apk-sha256" "SHA-256 command returned an invalid digest."
    return 1
  fi

  if apk_size_output="$(wc -c < "$apk_path" 2>&1)"; then
    :
  else
    _pr24_apk_error_output "apk-size" "Could not read the APK size." "$?" "$apk_size_output"
    return 1
  fi
  if [[ "$apk_size_output" =~ ^[[:space:]]*([0-9]+)[[:space:]]*$ ]]; then
    apk_size="${BASH_REMATCH[1]}"
  else
    _pr24_apk_error "apk-size" "The byte count returned by wc was invalid."
    return 1
  fi

  PR24_APK_SIZE_BYTES="$apk_size"
  PR24_CERT_SHA256="$certificate_digest"
  PR24_APK_PACKAGE="$actual_package"
  PR24_APK_PATH="$apk_path"

  printf 'OK [apksigner]: APK signature verified.\n'
  printf 'OK [certificate-digest]: Debug certificate SHA-256 is %s.\n' "$PR24_CERT_SHA256"
  printf 'OK [apk-sha256]: APK SHA-256 is %s.\n' "$PR24_APK_SHA256"
  printf 'OK [apk-size]: APK is %s bytes at %s.\n' "$PR24_APK_SIZE_BYTES" "$PR24_APK_PATH"
}
