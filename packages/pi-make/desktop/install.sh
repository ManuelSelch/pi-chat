#!/bin/bash
set -euo pipefail

desktop="$(cd "$(dirname "$0")" && pwd -P)"
checkout="$(cd "$desktop/../../.." && pwd -P)"
node="$(node -p 'process.execPath')"
npm_cli="$(node -p 'require("node:fs").realpathSync(process.argv[1])' "$(command -v npm)")"
destination=""
if [[ "${1:-}" == "--applications" ]]; then
  destination="${PI_CHAT_APPLICATIONS_DIR:-/Applications}"
  shift
fi
port="${1:-8788}"
if (( $# > 1 )) || [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
  echo "Expected a port from 1 to 65535." >&2
  exit 1
fi

checkout_id="$(printf '%s' "$checkout" | /usr/bin/shasum -a 256 | cut -c1-16)"
state="$HOME/Library/Application Support/Pi Chat Desktop/$checkout_id/$port"
umask 077
destination="${destination:-$state}"
mkdir -p "$state" "$destination"
destination="$(cd "$destination" && pwd -P)"
app_name="Pi Make"
bundle="$destination/$app_name.app"
if [[ -L "$bundle" ]]; then
  echo "Refusing to replace a symbolic link at $bundle." >&2
  exit 1
fi
if [[ -e "$bundle" ]]; then
  existing_id="$(/usr/bin/plutil -extract CFBundleIdentifier raw "$bundle/Contents/Info.plist" 2>/dev/null || true)"
  if [[ "$existing_id" != com.manuelselch.pi-chat.desktop.* ]]; then
    echo "Refusing to replace an unrecognized app at $bundle." >&2
    exit 1
  fi
fi
check_not_running() {
  if /bin/ps -Aww -o command= | /usr/bin/grep -Fx "$bundle/Contents/MacOS/PiChat" >/dev/null; then
    echo "Quit this copy of $app_name before reinstalling: $bundle" >&2
    exit 1
  fi
}
check_not_running
temp="$(mktemp -d "$destination/.pi-chat-install.XXXXXX")"
pending_current=""
cleanup() {
  if [[ -n "$pending_current" ]]; then rm -f "$pending_current"; fi
  if [[ -e "$temp/previous.app" ]]; then
    echo "The previous app was preserved at $temp/previous.app." >&2
  else
    rm -rf "$temp"
  fi
}
trap cleanup EXIT
staged_bundle="$temp/$app_name.app"
contents="$staged_bundle/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
cp "$desktop/lifecycle/infra/"*.mjs "$contents/Resources/"
cp "$desktop/../src/host/lifecycle/"{service,worker,plugin-settings-pipe,desktop-plugin-control}.mjs "$contents/Resources/"
cp "$desktop/resources/PiChat.icns" "$contents/Resources/PiChat.icns"

/usr/bin/swiftc -swift-version 6 -O -framework AppKit -framework WebKit -framework Security \
  "$desktop"/lifecycle/{app,infra,ui}/*.swift "$desktop"/plugin-settings/*.swift -o "$contents/MacOS/PiChat"

/usr/bin/plutil -create xml1 "$contents/Info.plist"
for entry in CFBundleExecutable:PiChat CFBundleName:"$app_name" CFBundleDisplayName:"$app_name" CFBundleIdentifier:"com.manuelselch.pi-chat.desktop.$port" CFBundlePackageType:APPL CFBundleVersion:1; do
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
/usr/bin/codesign --force --sign - "$staged_bundle"

current_version=""
if [[ -s "$state/current" ]]; then current_version="$(< "$state/current")"; fi
current_dist="$state/$current_version/packages/pi-make/dist"
if [[ ! "$current_version" =~ ^[[:xdigit:]]{8}(-[[:xdigit:]]{4}){3}-[[:xdigit:]]{12}$ || ! -f "$current_dist/host/index.js" || ! -f "$current_dist/web/index.html" ]]; then
  version="$(/usr/bin/uuidgen)"
  "$node" "$contents/Resources/build.mjs" "$checkout" "$state/$version" "$npm_cli" > "$state/build.log" 2>&1 || {
    rm -rf "$state/$version"
    echo "Build failed. See $state/build.log" >&2
    exit 1
  }
  pending_current="$(mktemp "$state/.current.XXXXXX")"
  printf '%s' "$version" > "$pending_current"
fi
check_not_running
if [[ -e "$bundle" ]]; then mv "$bundle" "$temp/previous.app"; fi
if ! mv "$staged_bundle" "$bundle"; then
  if [[ -e "$temp/previous.app" && ! -e "$bundle" && ! -L "$bundle" ]]; then
    mv "$temp/previous.app" "$bundle"
  fi
  exit 1
fi
if [[ -n "$pending_current" ]] && ! mv -f "$pending_current" "$state/current"; then
  mv "$bundle" "$staged_bundle"
  if [[ -e "$temp/previous.app" ]]; then mv "$temp/previous.app" "$bundle"; fi
  exit 1
fi
rm -rf "$temp/previous.app"
printf '%s\n' "$bundle"
