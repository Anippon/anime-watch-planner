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

_pr24_normalize_certificate_sha256() {
  local value="$1"

  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"

  if [[ "$value" =~ ^[[:xdigit:]]{64}$ ]]; then
    printf '%s' "${value,,}"
  elif [[ "$value" =~ ^[[:xdigit:]]{2}([[:space:]]*:[[:space:]]*[[:xdigit:]]{2}){31}$ ]]; then
    value="${value//:/}"
    value="${value//[[:space:]]/}"
    printf '%s' "${value,,}"
  elif [[ "$value" =~ ^[[:xdigit:]]{2}([[:space:]]+[[:xdigit:]]{2}){31}$ ]]; then
    value="${value//[[:space:]]/}"
    printf '%s' "${value,,}"
  else
    return 1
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
  local certificate_candidates=0
  local certificate_digest=""
  local candidate_digest=""
  local candidate_format=""
  local candidate_format_marker=""
  local normalized_candidate_digest=""
  local normalized_line=""
  local signer_id=""
  local signer_ids=" "
  local new_format=0
  local versioned_signer_lines=0
  local legacy_format=0
  local reported_signer_count_lines=0
  local reported_signer_count=""
  local versioned_digest_regex='^[[:space:]]*v[0-9]+([.][0-9]+)?[[:space:]]+signer[[:space:]]*:[[:space:]]*certificate[[:space:]]+sha([[:space:]]*-[[:space:]]*|[[:space:]]*)256[[:space:]]+digest[[:space:]]*:[[:space:]]*(.*)$'
  local legacy_digest_regex='^[[:space:]]*signer[[:space:]]*#[[:space:]]*([0-9]+)[[:space:]]+certificate[[:space:]]+sha([[:space:]]*-[[:space:]]*|[[:space:]]*)256[[:space:]]+digest[[:space:]]*:[[:space:]]*(.*)$'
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
    normalized_line="${line,,}"

    if [[ "$normalized_line" =~ ^[[:space:]]*number[[:space:]]+of[[:space:]]+signers[[:space:]]*:[[:space:]]*([0-9]+)[[:space:]]*$ ]]; then
      reported_signer_count_lines=$((reported_signer_count_lines + 1))
      reported_signer_count="${BASH_REMATCH[1]}"
    fi

    if [[ "$normalized_line" =~ ^[[:space:]]*v[0-9]+([.][0-9]+)?[[:space:]]+signer[[:space:]]*:[[:space:]]* ]]; then
      new_format=1
      versioned_signer_lines=$((versioned_signer_lines + 1))
    fi

    if [[ "$normalized_line" =~ ^[[:space:]]*signer[[:space:]]*#[[:space:]]*([0-9]+)[[:space:]]+certificate([[:space:]]|:) ]]; then
      legacy_format=1
      signer_id="${BASH_REMATCH[1]}"
      case "$signer_ids" in
        *" $signer_id "*) ;;
        *) signer_ids+="$signer_id " ;;
      esac
    fi

    candidate_digest=""
    candidate_format=""
    if [[ "$normalized_line" =~ $versioned_digest_regex ]]; then
      candidate_format="versioned"
      candidate_digest="${BASH_REMATCH[3]}"
    elif [[ "$normalized_line" =~ $legacy_digest_regex ]]; then
      candidate_format="legacy"
      signer_id="${BASH_REMATCH[1]}"
      if [[ "$signer_id" != "1" ]]; then
        _pr24_apk_error_output "certificate-digest" "Expected signer #1, got signer #$signer_id; refusing ambiguous signer identity." "$signature_status" "$signature_output"
        return 1
      fi
      candidate_digest="${BASH_REMATCH[3]}"
    fi

    if [[ -n "$candidate_format" ]]; then
      certificate_candidates=$((certificate_candidates + 1))
      if ! normalized_candidate_digest="$(_pr24_normalize_certificate_sha256 "$candidate_digest")"; then
        _pr24_apk_error_output "certificate-digest" "apksigner's SHA-256 certificate fingerprint was malformed; refusing to continue." "$signature_status" "$signature_output"
        return 1
      fi
      if [[ -z "$candidate_format_marker" ]]; then
        candidate_format_marker="$candidate_format"
      elif [[ "$candidate_format_marker" != "$candidate_format" ]]; then
        _pr24_apk_error_output "certificate-digest" "apksigner mixed versioned and legacy certificate labels; refusing ambiguous signer identity." "$signature_status" "$signature_output"
        return 1
      fi
      if [[ -z "$certificate_digest" ]]; then
        certificate_digest="$normalized_candidate_digest"
      elif [[ "$certificate_digest" != "$normalized_candidate_digest" ]]; then
        _pr24_apk_error_output "certificate-digest" "apksigner returned conflicting certificate SHA-256 fingerprints." "$signature_status" "$signature_output"
        return 1
      fi
    fi
  done <<< "$signature_output"

  if ((new_format && legacy_format)); then
    _pr24_apk_error_output "certificate-digest" "apksigner mixed versioned and legacy signer output; refusing ambiguous signer identity." "$signature_status" "$signature_output"
    return 1
  fi
  if ((new_format)); then
    if ((reported_signer_count_lines != 1)) || [[ "$reported_signer_count" != "1" ]] || ((versioned_signer_lines == 0)); then
      _pr24_apk_error_output "certificate-digest" "Versioned apksigner output must report exactly one signer and include a versioned signer record." "$signature_status" "$signature_output"
      return 1
    fi
    if [[ "$candidate_format_marker" != "versioned" ]]; then
      _pr24_apk_error_output "certificate-digest" "Versioned apksigner output did not contain a versioned certificate SHA-256 digest." "$signature_status" "$signature_output"
      return 1
    fi
  elif ((legacy_format)); then
    if [[ "$signer_ids" != " 1 " ]]; then
      _pr24_apk_error_output "certificate-digest" "Expected exactly one legacy certificate signer (#1); output was missing or ambiguous." "$signature_status" "$signature_output"
      return 1
    fi
    if ((reported_signer_count_lines > 1)) || { ((reported_signer_count_lines == 1)) && [[ "$reported_signer_count" != "1" ]]; }; then
      _pr24_apk_error_output "certificate-digest" "Legacy apksigner output reported multiple or unexpected signer counts." "$signature_status" "$signature_output"
      return 1
    fi
    if ((certificate_candidates != 1)) || [[ "$candidate_format_marker" != "legacy" ]]; then
      _pr24_apk_error_output "certificate-digest" "Legacy apksigner output must contain exactly one SHA-256 certificate fingerprint for signer #1." "$signature_status" "$signature_output"
      return 1
    fi
  else
    _pr24_apk_error_output "certificate-digest" "apksigner output did not identify a supported signer format." "$signature_status" "$signature_output"
    return 1
  fi

  if ((certificate_candidates == 0)) || [[ ! "$certificate_digest" =~ ^[[:xdigit:]]{64}$ ]]; then
    _pr24_apk_error_output "certificate-digest" "Expected one unique valid 64-digit SHA-256 certificate fingerprint." "$signature_status" "$signature_output"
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
