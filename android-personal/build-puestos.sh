#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out="$(realpath -m "${1:-$PWD/build-puestos}")"
mkdir -p "$out"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for puesto in puerta ropero; do
  label="${puesto^}"
  mkdir -p "$tmp/$puesto"
  cp -r AndroidManifest.xml build.sh res src "$tmp/$puesto/"
  python3 - "$tmp/$puesto" "$puesto" "$label" <<'PY'
import pathlib,sys
root,puesto,label=pathlib.Path(sys.argv[1]),sys.argv[2],sys.argv[3]
p=root/'AndroidManifest.xml'
s=p.read_text().replace('package="com.maggyk.ticket.personal"',f'package="com.maggyk.ticket.{puesto}"').replace('android:versionCode="160"','android:versionCode="166"').replace('android:versionName="16.0"','android:versionName="16.6"').replace('MAGGYK Personal',f'MAGGYK {label}').replace('android:name=".MainActivity"','android:name="com.maggyk.ticket.personal.MainActivity"')
p.write_text(s)
p=root/'src/com/maggyk/ticket/personal/MainActivity.java'
s=p.read_text().replace('?configurar=personal"',f'?configurar=personal&puesto={puesto}&v=166"').replace('!"jefe".equals(u.getQueryParameter("configurar"))',f'"personal".equals(u.getQueryParameter("configurar")) && "{puesto}".equals(u.getQueryParameter("puesto")) && u.getFragment() == null').replace('MAGGYK Personal',f'MAGGYK {label}')
p.write_text(s)
PY
  bash "$tmp/$puesto/build.sh" "$tmp/$puesto/output"
  cp "$tmp/$puesto/output/MAGGYK_Personal_V16.apk" "$out/MAGGYK_${label}_V16_6.apk"
done
