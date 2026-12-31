#!/usr/bin/env bash
# Signs the store build with the upload key, on the computer that holds the key.
#   apps/mobile/scripts/sign-android.sh wearwise-unsigned.aab wearwise.aab
# The key's folder is ~/wearwise-secrets/android-upload-key, or ANDROID_UPLOAD_KEY_DIR.
# The password is read from its file, so it's never shown or typed.
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <unsigned.aab> <signed.aab>" >&2
  exit 2
fi
unsigned=$1
signed=$2
dir=${ANDROID_UPLOAD_KEY_DIR:-$HOME/wearwise-secrets/android-upload-key}
key=(-keystore "$dir/wearwise-upload.keystore" -storepass:file "$dir/password.txt")

if [[ -e $signed ]]; then
  echo "$signed is already there. Choose another name." >&2
  exit 1
fi
if unzip -l "$unsigned" | grep -qE 'META-INF/.*\.(SF|RSA|DSA|EC)$'; then
  echo "$unsigned is already signed. Use the unsigned file." >&2
  exit 1
fi

# jarsigner, run from Java itself, so a plain Java runtime is enough.
jarsigner() { java -m jdk.jartool/sun.security.tools.jarsigner.Main "$@"; }
fingerprint() { grep -m1 -oP 'SHA256: \K[0-9A-F:]+'; }

if ! log=$(jarsigner "${key[@]}" -digestalg SHA-256 -sigalg SHA256withRSA \
  -signedjar "$signed" "$unsigned" upload 2>&1); then
  echo "$log" >&2
  exit 1
fi

# Signed, whole, and by this key.
result=$(jarsigner -verify "$signed")
expected=$(keytool -list -v "${key[@]}" -alias upload | fingerprint)
actual=$(keytool -printcert -jarfile "$signed" | fingerprint)
if [[ $result != *"jar verified."* || -z $expected || $actual != "$expected" ]]; then
  rm -f "$signed"
  echo "The signature didn't check out, so nothing was kept." >&2
  exit 1
fi
echo "Signed: $signed"
echo "Upload key (public): $actual"
