#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_PLATFORM:?}" "${ANDROID_BUILD_TOOLS:?}" "${ECJ_JAR:?}" "${MGK_KEYSTORE:?}" "${MGK_KEY_PASSWORD:?}"
out="$(realpath -m "${1:?Directorio absoluto de pruebas}")"
mkdir -p "$out/classes" "$out/dex"
bt="$ANDROID_BUILD_TOOLS"
"$bt/aapt2" link -I "$ANDROID_PLATFORM" --manifest AndroidManifest.xml -o "$out/base.apk"
java -jar "$ECJ_JAR" -8 -bootclasspath "$ANDROID_PLATFORM:$bt/core-lambda-stubs.jar" -d "$out/classes" NativeSmokeInstrumentation.java
(cd "$out/classes" && zip -qr "$out/classes.jar" .)
"$bt/d8" --min-api 26 --lib "$ANDROID_PLATFORM" --output "$out/dex" "$out/classes.jar"
(cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$bt/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
"$bt/apksigner" sign --ks "$MGK_KEYSTORE" --ks-key-alias maggyk --ks-pass env:MGK_KEY_PASSWORD --key-pass env:MGK_KEY_PASSWORD --out "$out/MAGGYK_QA_ONLY.apk" "$out/aligned.apk"
