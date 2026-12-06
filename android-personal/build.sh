#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_PLATFORM:?Ruta a android.jar}"
: "${ANDROID_BUILD_TOOLS:?Ruta a build-tools}"
: "${MGK_KEYSTORE:?Ruta a PKCS12}"
: "${MGK_KEY_PASSWORD:?Contraseña mediante variable de entorno}"
out="${1:-$PWD/build}"
mkdir -p "$out/classes" "$out/dex"
bt="$ANDROID_BUILD_TOOLS"
"$bt/aapt2" compile --dir res -o "$out/res.zip"
"$bt/aapt2" link -I "$ANDROID_PLATFORM" --manifest AndroidManifest.xml -o "$out/base.apk" "$out/res.zip"
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -bootclasspath "$ANDROID_PLATFORM:$bt/core-lambda-stubs.jar" -d "$out/classes" $(find src -name '*.java')
else
  : "${ECJ_JAR:?Ruta a compilador Eclipse ECJ}"
  java -jar "$ECJ_JAR" -8 -bootclasspath "$ANDROID_PLATFORM:$bt/core-lambda-stubs.jar" -d "$out/classes" $(find src -name '*.java')
fi
(cd "$out/classes" && zip -qr "$out/classes.jar" .)
"$bt/d8" --min-api 23 --lib "$ANDROID_PLATFORM" --output "$out/dex" "$out/classes.jar"
(cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$bt/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
"$bt/apksigner" sign --ks "$MGK_KEYSTORE" --ks-key-alias maggyk --ks-pass env:MGK_KEY_PASSWORD --key-pass env:MGK_KEY_PASSWORD --out "$out/MAGGYK_Personal_V16.apk" "$out/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs "$out/MAGGYK_Personal_V16.apk"
