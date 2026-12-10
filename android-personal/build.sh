#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_PLATFORM:?Ruta a android.jar}"
: "${ANDROID_BUILD_TOOLS:?Ruta a build-tools}"
: "${MGK_KEYSTORE:?Ruta a PKCS12}"
: "${MGK_KEY_PASSWORD:?Contraseña mediante variable de entorno}"
out="$(realpath -m "${1:-$PWD/build}")"
flavor="${2:-personal}"
case "$flavor" in full|personal|puerta|ropero) ;; *) printf 'Puesto no válido\n' >&2; exit 1 ;; esac
mkdir -p "$out"
work="$(mktemp -d "$out/.compile.XXXXXX")"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/dex" "$work/src"
bt="$ANDROID_BUILD_TOOLS"
cp -r src/. "$work/src/"
python3 - "$work" "$flavor" <<'PY'
import pathlib,sys,xml.etree.ElementTree as ET
out,flavor=pathlib.Path(sys.argv[1]),sys.argv[2]
ns='http://schemas.android.com/apk/res/android'
ET.register_namespace('android',ns)
labels={'full':'MAGGYK Ticket','personal':'MAGGYK Personal','puerta':'MAGGYK Puerta','ropero':'MAGGYK Ropero'}
package='com.maggyk.ticket'+('' if flavor=='full' else '.'+flavor)
query='?v=200' if flavor=='full' else '?configurar=personal&v=200'+('' if flavor=='personal' else '&puesto='+flavor)
root=ET.parse('AndroidManifest.xml')
root.getroot().set('package',package)
root.getroot().find('application').set('{'+ns+'}label',labels[flavor])
root.getroot().find('application/provider').set('{'+ns+'}authorities',package+'.files')
root.write(out/'AndroidManifest.xml',encoding='unicode')
(out/'src/com/maggyk/ticket/personal/AppConfig.java').write_text('''package com.maggyk.ticket.personal;
final class AppConfig {
 static final String MODE = "%s";
 static final String QUERY = "%s";
 static final String VERSION = "20.0";
 static final String TITLE = "%s";
 static final String APK_NAME = "%s";
}
'''%(flavor,query,labels[flavor],labels[flavor].replace(' ','_')+'_V20_0.apk'))
PY
"$bt/aapt2" compile --dir res -o "$work/res.zip"
"$bt/aapt2" link -I "$ANDROID_PLATFORM" --manifest "$work/AndroidManifest.xml" -A assets -o "$work/base.apk" "$work/res.zip"
mapfile -d '' sources < <(find "$work/src" -name '*.java' -print0)
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -bootclasspath "$ANDROID_PLATFORM:$bt/core-lambda-stubs.jar" -d "$work/classes" "${sources[@]}"
else
  : "${ECJ_JAR:?Ruta a compilador Eclipse ECJ}"
  java -jar "$ECJ_JAR" -8 -bootclasspath "$ANDROID_PLATFORM:$bt/core-lambda-stubs.jar" -d "$work/classes" "${sources[@]}"
fi
(cd "$work/classes" && zip -qr "$work/classes.jar" .)
"$bt/d8" --min-api 23 --lib "$ANDROID_PLATFORM" --output "$work/dex" "$work/classes.jar"
(cd "$work/dex" && zip -q "$work/base.apk" classes.dex)
"$bt/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
case "$flavor" in full) label=Ticket;; personal) label=Personal;; puerta) label=Puerta;; ropero) label=Ropero;; esac
apk="$out/MAGGYK_${label}_V20_0.apk"
"$bt/apksigner" sign --ks "$MGK_KEYSTORE" --ks-key-alias maggyk --ks-pass env:MGK_KEY_PASSWORD --key-pass env:MGK_KEY_PASSWORD --out "$apk" "$work/aligned.apk"
"$bt/zipalign" -c 4 "$apk"
"$bt/apksigner" verify --verbose --print-certs "$apk"
