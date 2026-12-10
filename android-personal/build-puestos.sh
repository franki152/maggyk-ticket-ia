#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out="$(realpath -m "${1:-$PWD/build-puestos}")"
mkdir -p "$out"
for puesto in puerta ropero; do
  bash build.sh "$out/$puesto" "$puesto"
  cp "$out/$puesto/MAGGYK_${puesto^}_V20_0.apk" "$out/"
done
