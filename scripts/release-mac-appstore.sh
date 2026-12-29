#!/bin/sh
# Builds the Mac app for the Mac App Store: universal, sandboxed (src-tauri/Margin.appstore.entitlements).
# (The direct download is scripts/release-mac.sh.)
#
#   APPLE_TEAM_ID=XXXXXXXXXX BUILD_NUMBER=1 sh scripts/release-mac-appstore.sh            → a .pkg in src-tauri/target/appstore
#   APPLE_TEAM_ID=XXXXXXXXXX BUILD_NUMBER=1 sh scripts/release-mac-appstore.sh --upload   → App Store Connect
#
# Needs the Apple account in Xcode ▸ Settings ▸ Accounts (Xcode makes the certificates and
# profile), and for --upload the macOS platform on the app's record in App Store Connect. Every
# upload of a version needs a new BUILD_NUMBER.
set -eu
cd "$(dirname "$0")/.."
# Homebrew's xattr shadows Apple's, which the bundler needs.
PATH="/usr/bin:$PATH"
export PATH

fail() { echo "release-mac-appstore: $1" >&2; exit 1; }

: "${APPLE_TEAM_ID:?set APPLE_TEAM_ID (Xcode ▸ Settings ▸ Accounts, or developer.apple.com ▸ Membership)}"
: "${BUILD_NUMBER:?set BUILD_NUMBER, higher than the last build uploaded}"
case "$BUILD_NUMBER" in *[!0-9.]*) fail "BUILD_NUMBER is digits and dots" ;; esac
case "${1:-}" in
  "") destination="export" ;;
  --upload) destination="upload" ;;
  *) fail "unknown option $1" ;;
esac

target="${CARGO_TARGET_DIR:-src-tauri/target}"
out="$target/appstore"
entitlements=src-tauri/Margin.appstore.entitlements

rustup target add x86_64-apple-darwin aarch64-apple-darwin
# Signed below and by Xcode, never notarized: the App Store does its own checks.
env -u APPLE_SIGNING_IDENTITY -u APPLE_API_KEY -u APPLE_API_KEY_PATH -u APPLE_ID \
  npm run tauri build -- --target universal-apple-darwin --bundles app \
  --config "{\"bundle\":{\"macOS\":{\"bundleVersion\":\"$BUILD_NUMBER\"}}}"

# Xcode signs, packages and uploads archives, so the app goes into one.
rm -rf "$out"
archive="$out/Margin.xcarchive"
app="$archive/Products/Applications/Margin.app"
mkdir -p "$archive/Products/Applications"
cp -R "$target/universal-apple-darwin/release/bundle/macos/Margin.app" "$app"
xattr -cr "$app"
# The export keeps the entitlements it finds in the app.
codesign --force --sign - --options runtime --entitlements "$entitlements" "$app"

plist() { /usr/libexec/PlistBuddy -c "$1" "$2" >/dev/null; }
read_info() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Contents/Info.plist"; }
info="$archive/Info.plist"
plist "Add :ArchiveVersion integer 2" "$info"
plist "Add :Name string Margin" "$info"
plist "Add :SchemeName string Margin" "$info"
plist "Add :CreationDate date $(date)" "$info"
plist "Add :ApplicationProperties dict" "$info"
plist "Add :ApplicationProperties:ApplicationPath string Applications/Margin.app" "$info"
plist "Add :ApplicationProperties:CFBundleIdentifier string $(read_info CFBundleIdentifier)" "$info"
plist "Add :ApplicationProperties:CFBundleShortVersionString string $(read_info CFBundleShortVersionString)" "$info"
plist "Add :ApplicationProperties:CFBundleVersion string $(read_info CFBundleVersion)" "$info"
plist "Add :ApplicationProperties:Team string $APPLE_TEAM_ID" "$info"
plist "Add :ApplicationProperties:Architectures array" "$info"
plist "Add :ApplicationProperties:Architectures:0 string arm64" "$info"
plist "Add :ApplicationProperties:Architectures:1 string x86_64" "$info"

options="$out/ExportOptions.plist"
plist "Add :method string app-store-connect" "$options"
plist "Add :destination string $destination" "$options"
plist "Add :teamID string $APPLE_TEAM_ID" "$options"
plist "Add :signingStyle string automatic" "$options"
plist "Add :manageAppVersionAndBuildNumber bool false" "$options"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$out" \
  -exportOptionsPlist "$options" -allowProvisioningUpdates
