#!/bin/sh
# Builds the Mac app for other Macs: universal, signed with a Developer ID, notarized and stapled.
#
#   APPLE_SIGNING_IDENTITY="Developer ID Application: Name (TEAMID)"   (security find-identity -v -p codesigning)
# and one way to reach Apple's notary service:
#   APPLE_API_ISSUER, APPLE_API_KEY (the key's ID), APPLE_API_KEY_PATH   an App Store Connect API key
#     (better: the password below can be seen by other programs on this Mac while it is in use)
#   APPLE_ID, APPLE_PASSWORD (an app-specific password), APPLE_TEAM_ID
#
# Nothing is published: the .dmg is left in src-tauri/target.
set -eu
cd "$(dirname "$0")/.."
# Homebrew's xattr shadows Apple's, which the bundler needs.
PATH="/usr/bin:$PATH"
export PATH

fail() { echo "release-mac: $1" >&2; exit 1; }

[ -n "${APPLE_SIGNING_IDENTITY:-}" ] || fail "set APPLE_SIGNING_IDENTITY (see the top of this script)"
security find-identity -v -p codesigning | grep -qF "$APPLE_SIGNING_IDENTITY" \
  || fail "no certificate “${APPLE_SIGNING_IDENTITY}” in the keychain (Xcode ▸ Settings ▸ Accounts ▸ Manage Certificates)"
if [ -n "${APPLE_API_KEY_PATH:-}" ]; then
  : "${APPLE_API_ISSUER:?set APPLE_API_ISSUER}" "${APPLE_API_KEY:?set APPLE_API_KEY}"
  [ -r "$APPLE_API_KEY_PATH" ] || fail "can’t read APPLE_API_KEY_PATH"
  set -- --key "$APPLE_API_KEY_PATH" --key-id "$APPLE_API_KEY" --issuer "$APPLE_API_ISSUER"
elif [ -n "${APPLE_ID:-}" ]; then
  : "${APPLE_PASSWORD:?set APPLE_PASSWORD}" "${APPLE_TEAM_ID:?set APPLE_TEAM_ID}"
  set -- --apple-id "$APPLE_ID" --password "$APPLE_PASSWORD" --team-id "$APPLE_TEAM_ID"
else
  fail "set the notary credentials (see the top of this script)"
fi

rustup target add x86_64-apple-darwin aarch64-apple-darwin
bundle=src-tauri/target/universal-apple-darwin/release/bundle
rm -f "$bundle"/dmg/*.dmg
# Tauri signs, notarizes and staples the app; the disk image is ours to do.
npm run tauri build -- --target universal-apple-darwin
app="$bundle/macos/Margin.app"
dmg=$(ls "$bundle"/dmg/*.dmg)
xcrun notarytool submit "$dmg" --wait "$@"
xcrun stapler staple "$dmg"

echo "== Checks, as another Mac makes them"
codesign --verify --deep --strict "$app"
xcrun stapler validate "$app"
xcrun stapler validate "$dmg"
spctl --assess --type execute --verbose "$app"
spctl --assess --type open --context context:primary-signature --verbose "$dmg"
# By file name alone, so `shasum -c` works beside the download.
(cd "$(dirname "$dmg")" && shasum -a 256 "$(basename "$dmg")" | tee "$(basename "$dmg").sha256")
