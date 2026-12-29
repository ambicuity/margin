#!/bin/sh
# Archives the iPhone and iPad app (native/) for TestFlight and the App Store.
#
#   APPLE_TEAM_ID=XXXXXXXXXX BUILD_NUMBER=2 sh scripts/release-ios.sh            → an .ipa in native/build/release
#   APPLE_TEAM_ID=XXXXXXXXXX BUILD_NUMBER=2 sh scripts/release-ios.sh --upload   → App Store Connect
#
# Needs the Apple account in Xcode ▸ Settings ▸ Accounts (Xcode makes the certificate and
# profile), and for --upload the app's record in App Store Connect. Every upload of a version
# needs a new BUILD_NUMBER.
set -eu
cd "$(dirname "$0")/../native"

: "${APPLE_TEAM_ID:?set APPLE_TEAM_ID (Xcode ▸ Settings ▸ Accounts, or developer.apple.com ▸ Membership)}"
: "${BUILD_NUMBER:?set BUILD_NUMBER, higher than the last build uploaded}"
case "${1:-}" in
  "") destination=export ;;
  --upload) destination=upload ;;
  *) echo "release-ios: unknown option $1" >&2; exit 1 ;;
esac

out=build/release
mkdir -p "$out"
xcodegen generate --quiet
xcodebuild -project MarginNative.xcodeproj -scheme MarginiOS -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$out/Margin.xcarchive" -derivedDataPath build/dd-release \
  -allowProvisioningUpdates -quiet \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic CURRENT_PROJECT_VERSION="$BUILD_NUMBER" archive

options="$out/ExportOptions.plist"
rm -f "$options"
/usr/libexec/PlistBuddy -c "Add :method string app-store-connect" -c "Add :destination string $destination" \
  -c "Add :teamID string $APPLE_TEAM_ID" -c "Add :signingStyle string automatic" \
  -c "Add :manageAppVersionAndBuildNumber bool false" "$options" >/dev/null
xcodebuild -exportArchive -archivePath "$out/Margin.xcarchive" -exportPath "$out" \
  -exportOptionsPlist "$options" -allowProvisioningUpdates
