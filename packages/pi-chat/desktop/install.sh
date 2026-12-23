#!/bin/bash
set -euo pipefail

desktop="$(cd "$(dirname "$0")" && pwd -P)"
checkout="$(cd "$desktop/../../.." && pwd -P)"
node="$(node -p 'process.execPath')"
npm_cli="$(node -p 'require("node:fs").realpathSync(process.argv[1])' "$(command -v npm)")"
port="${1:-8788}"
if [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
  echo "Expected a port from 1 to 65535." >&2
  exit 1
fi

checkout_id="$(printf '%s' "$checkout" | /usr/bin/shasum -a 256 | cut -c1-16)"
state="$HOME/Library/Application Support/Pi Chat Desktop/$checkout_id/$port"
umask 077
mkdir -p "$state"
bundle="$state/Pi Chat.app"
temp="$(mktemp -d "$state/install.XXXXXX")"
trap 'rm -rf "$temp"' EXIT
contents="$temp/Pi Chat.app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
cp "$desktop/lifecycle/infra/build.mjs" "$contents/Resources/build.mjs"
cp "$desktop/resources/PiChat.icns" "$contents/Resources/PiChat.icns"

/usr/bin/swiftc -swift-version 6 -O -framework AppKit -framework WebKit \
  "$desktop"/lifecycle/{app,infra,ui}/*.swift -o "$contents/MacOS/PiChat"

/usr/bin/plutil -create xml1 "$contents/Info.plist"
for entry in CFBundleExecutable:PiChat CFBundleName:"Pi Chat" CFBundleIdentifier:"com.manuelselch.pi-chat.desktop.$port" CFBundlePackageType:APPL CFBundleVersion:1; do
  /usr/bin/plutil -insert "${entry%%:*}" -string "${entry#*:}" "$contents/Info.plist"
done
for key in Checkout NodePath NpmPath StatePath; do
  case "$key" in
    Checkout) value="$checkout" ;;
    NodePath) value="$node" ;;
    NpmPath) value="$npm_cli" ;;
    StatePath) value="$state" ;;
  esac
  /usr/bin/plutil -insert "$key" -string "$value" "$contents/Info.plist"
done
/usr/bin/plutil -insert CFBundleIconFile -string PiChat.icns "$contents/Info.plist"
/usr/bin/plutil -insert Port -integer "$port" "$contents/Info.plist"
/usr/bin/plutil -insert NSAppTransportSecurity -json '{"NSAllowsLocalNetworking":true}' "$contents/Info.plist"
/usr/bin/codesign --force --sign - "$temp/Pi Chat.app"

if [[ ! -s "$state/current" ]]; then
  version="$(/usr/bin/uuidgen)"
  "$node" "$contents/Resources/build.mjs" "$checkout" "$state/$version" "$npm_cli" > "$state/build.log" 2>&1 || {
    rm -rf "$state/$version"
    echo "Build failed. See $state/build.log" >&2
    exit 1
  }
  printf '%s' "$version" > "$state/current"
fi
mkdir -p "$bundle"
# Do not replace a running installation: quit this app before reinstalling.
if /usr/bin/pgrep -f -q "^$bundle/Contents/MacOS/PiChat$"; then
  echo "Quit this copy of Pi Chat before reinstalling its native shell." >&2
  exit 1
fi
rm -rf "$bundle/Contents"
mv "$contents" "$bundle/Contents"
printf '%s\n' "$bundle"
