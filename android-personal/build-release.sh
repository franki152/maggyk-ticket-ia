#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out="$(realpath -m "${1:-$PWD/build-release}")"
mkdir -p "$out"
for flavor in full personal puerta ropero; do
  bash build.sh "$out/build/$flavor" "$flavor"
  case "$flavor" in full) label=Ticket;; personal) label=Personal;; puerta) label=Puerta;; ropero) label=Ropero;; esac
  cp "$out/build/$flavor/MAGGYK_${label}_V20_0.apk" "$out/"
done
(cd "$out" && sha256sum MAGGYK_*_V20_0.apk > SHA256SUMS.txt)
