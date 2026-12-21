#!/usr/bin/env bash
# Build the verified release folder: web zip, Linux deb + AppImage, source zip, SHA256SUMS.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${RELEASE_DIR:-/cursor/stores/self/closet-to-cash-release}"
cd "$root"

npm run build:web
if [[ ! -d src-tauri/target/release/bundle/deb ]] || [[ ! -d src-tauri/target/release/bundle/appimage ]]; then
  echo "desktop bundles missing; building deb and AppImage" >&2
  npm run tauri -- build --bundles deb,appimage
fi

deb="$(find src-tauri/target/release/bundle/deb -name '*.deb' -print -quit)"
appimage="$(find src-tauri/target/release/bundle/appimage -name '*.AppImage' -print -quit)"
[[ -n "$deb" && -n "$appimage" ]] || { echo "missing deb or AppImage" >&2; exit 1; }

stage="$(mktemp -d)"
dpkg-deb -R "$deb" "$stage/deb"
python3 "$root/scripts/dedupe-deb-depends.py" "$stage/deb/DEBIAN/control"
mkdir -p "$stage/debout"
dpkg-deb -b "$stage/deb" "$stage/debout/$(basename "$deb")"
deb="$stage/debout/$(basename "$deb")"

# Depends must list each package once.
awk -F': ' '/^Depends:/{print $2}' "$stage/deb/DEBIAN/control" | tr ',' '\n' | sed 's/^ *//;s/ *(.*//;s/ *$//' | sort | uniq -d | grep . && {
  echo "duplicate deb Depends remain" >&2
  exit 1
} || true

mkdir -p "$out"
rm -f "$out"/*.zip "$out"/*.deb "$out"/*.AppImage "$out"/SHA256SUMS
(
  cd dist
  zip -r -X "$out/hanger-hustle-web.zip" .
)
cp "$deb" "$out/$(basename "$deb")"
cp "$appimage" "$out/$(basename "$appimage")"
git archive --format=zip --prefix=closet-to-cash/ -o "$out/closet-to-cash-source.zip" HEAD
(
  cd "$out"
  sha256sum ./*.zip ./*.deb ./*.AppImage > SHA256SUMS
  sha256sum -c SHA256SUMS
)
echo "release ready in $out"
rm -rf "$stage"
