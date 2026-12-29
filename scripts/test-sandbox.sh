#!/bin/sh
# Runs the Rust tests inside the Mac App Store sandbox, with the entitlements that build ships with.
# macOS makes a container for it: ~/Library/Containers/engineer.riteshrana.margin.sandboxtests.
#   scripts/test-sandbox.sh [test filter and options, as after `cargo test --`]
set -eu
cd "$(dirname "$0")/.."

binary=$(cargo test --manifest-path src-tauri/Cargo.toml --lib --no-run --message-format=json \
  | sed -n 's/.*"executable":"\([^"]*\)".*/\1/p' | tail -1)
[ -x "$binary" ] || { echo "test-sandbox: no test program was built" >&2; exit 1; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
app="$work/SandboxTests.app"
mkdir -p "$app/Contents/MacOS"
cp "$binary" "$app/Contents/MacOS/SandboxTests"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>SandboxTests</string>
<key>CFBundleIdentifier</key><string>engineer.riteshrana.margin.sandboxtests</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
# The AI tests also play the service, so they alone may listen for connections; the app may not.
cp src-tauri/Margin.appstore.entitlements "$work/tests.entitlements"
/usr/libexec/PlistBuddy -c "Add :com.apple.security.network.server bool true" "$work/tests.entitlements"
codesign --force --sign - --entitlements "$work/tests.entitlements" "$app"
MARGIN_EXPECT_SANDBOX=1 "$app/Contents/MacOS/SandboxTests" "$@"
