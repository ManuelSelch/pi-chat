#!/bin/bash
set -euo pipefail

app="$(cd "$(dirname "$0")/.." && pwd -P)"
mark="$app/public/pi.svg"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir "$out/PiChat.iconset"

# Embed the same favicon geometry in the Apple touch and macOS app tiles.
write_svg() {
  local outer="$1" scale="$2" inset="$3" radius="$4"
  {
    printf '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">\n'
    printf '<g transform="translate(%s %s) scale(%s)"><rect width="1024" height="1024" rx="%s" fill="#f6f6f6"/>\n' "$outer" "$outer" "$scale" "$radius"
    printf '<svg x="%s" y="%s" width="926" height="926"\n' "$inset" "$inset"
    # The canonical mark keeps the viewBox, color and paths; position only changes on the plates.
    awk 'NR == 1 { sub(/^<svg /, ""); } { print }' "$mark"
    printf '</g></svg>\n'
  }
}

write_svg 0 1 49 0 > "$out/touch.svg"
write_svg 96 0.8125 49 235 > "$out/desktop.svg"
rsvg-convert "$out/touch.svg" -o "$out/apple-touch-icon.png"
for size in 16 32 128 256 512; do
  rsvg-convert -w "$size" -h "$size" "$out/desktop.svg" -o "$out/PiChat.iconset/icon_${size}x${size}.png"
  rsvg-convert -w "$((size * 2))" -h "$((size * 2))" "$out/desktop.svg" -o "$out/PiChat.iconset/icon_${size}x${size}@2x.png"
done
/usr/bin/iconutil -c icns "$out/PiChat.iconset" -o "$out/PiChat.icns"
mkdir -p "$app/desktop/resources"
cp "$out/apple-touch-icon.png" "$app/public/apple-touch-icon.png"
cp "$out/PiChat.icns" "$app/desktop/resources/PiChat.icns"
