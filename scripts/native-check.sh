#!/bin/sh
# Tests and builds the native SwiftUI apps (native/README.md). `--ui` also runs the iOS UI
# tests in the Simulator (they drive the Simulator only, never the Mac's own pointer).
set -eu
cd "$(dirname "$0")/../native"
# MarginKit's tests run through Xcode, which compiles its String Catalog (plain `swift test`
# copies the .xcstrings uncompiled, so English plurals like "1 word" can't be checked there).
# No pipe, so a failing test fails the check.
echo "== MarginKit (Swift Testing, via xcodebuild)"
(cd MarginKit && xcodebuild test -scheme MarginKit -derivedDataPath ../build/kitdd \
  -destination 'platform=macOS,arch=arm64' -quiet)
command -v xcodegen >/dev/null && xcodegen generate --quiet
echo "== Mac app"
xcodebuild -project MarginNative.xcodeproj -scheme MarginMac -derivedDataPath build/dd -destination 'platform=macOS,arch=arm64' build -quiet
echo "== iOS app"
xcodebuild -project MarginNative.xcodeproj -scheme MarginiOS -derivedDataPath build/dd \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' CODE_SIGNING_ALLOWED=NO build -quiet
if [ "${1:-}" = "--ui" ]; then
  echo "== iOS UI tests (with the stand-in AI service on 127.0.0.1:8765)"
  python3 ../scripts/mock-ai-server.py 8765 &
  mock=$!
  trap 'kill $mock 2>/dev/null' EXIT
  sleep 1
  xcodebuild -project MarginNative.xcodeproj -scheme MarginiOS -derivedDataPath build/dd \
    -destination 'platform=iOS Simulator,name=iPhone 17 Pro' CODE_SIGNING_ALLOWED=NO test -quiet
fi
echo "Native checks passed."
