#!/usr/bin/env bash
# CI-only test package. Never copy this APK to the delivery artifact path.
set -euo pipefail
cd "$(dirname "$0")/../expo"
[[ "${CI:-}" == true && "${GITHUB_ACTIONS:-}" == true ]] || { echo 'QA APK may only be built in disposable GitHub Actions runners.' >&2; exit 2; }
[[ ! -e android ]] || { echo 'Refusing to overwrite an existing native project.' >&2; exit 2; }
export EXPO_NO_DOTENV=1 EXPO_PUBLIC_LOVABLE_API_URL=http://127.0.0.1:4173
export EXPO_PUBLIC_LOVABLE_AUTH_ISSUER='' EXPO_PUBLIC_LOVABLE_AUTH_CLIENT_ID='' EXPO_PUBLIC_LOVABLE_AUTH_BACKEND_AUDIENCE=''
export EXPO_PUBLIC_LOVABLE_BUILD_KIND=qa
bun install --frozen-lockfile
# Different ID/scheme/name ensures the artifact cannot upgrade a real installation.
node --input-type=module <<'JS'
import fs from 'node:fs';
const config=JSON.parse(fs.readFileSync('app.json','utf8'));
if(config.expo.android.package!=='app.animewatchplanner.rmzg3s') throw Error('Unexpected source package');
config.expo.android.package+=".qa";
config.expo.name='Mi anime QA (NO DISTRIBUIR)';
config.expo.scheme='awp-qa';
fs.writeFileSync('app.json', JSON.stringify(config,null,2)+'\n');
JS
./node_modules/.bin/expo prebuild --platform android --no-install
# Only the disposable native build can make HTTP requests, and only to the local fixture.
# Never commit this manifest or use it in the connected ARM64 build.
python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET
p=Path('android/app/src/main/AndroidManifest.xml')
ns='http://schemas.android.com/apk/res/android'
ET.register_namespace('android',ns)
ET.register_namespace('tools','http://schemas.android.com/tools')
root=ET.parse(p)
app=root.getroot().find('application')
assert app is not None
app.set('{'+ns+'}usesCleartextTraffic','true')
root.write(p,encoding='utf-8',xml_declaration=True)
PY
wrapper=android/gradle/wrapper/gradle-wrapper.properties
expected_distribution='distributionUrl=https\://services.gradle.org/distributions/gradle-9.4.1-bin.zip'
expected_checksum='distributionSha256Sum=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb'
grep -Fqx "$expected_distribution" "$wrapper"
if grep -q '^distributionSha256Sum=' "$wrapper"; then grep -Fqx "$expected_checksum" "$wrapper"; else printf '%s\n' "$expected_checksum" >> "$wrapper"; fi
./android/gradlew -p android -PreactNativeArchitectures=x86_64 assembleRelease --no-daemon
apk=android/app/build/outputs/apk/release/app-release.apk
python3 - "$apk" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    libs={n.split('/')[1] for n in z.namelist() if n.startswith('lib/') and n.endswith('.so')}
    if libs!={'x86_64'}: raise SystemExit(f'Unexpected QA ABIs: {libs}')
    bundle=z.read('assets/index.android.bundle')
    if len(bundle)<10000 or b'http://127.0.0.1:4173' not in bundle: raise SystemExit('Missing embedded QA fixture configuration')
PY
"${ANDROID_HOME:?}/build-tools/37.0.0/aapt2" dump badging "$apk" | grep -F "package: name='app.animewatchplanner.rmzg3s.qa'"
