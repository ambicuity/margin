#!/bin/sh
# Compiles the Shortcuts actions' file operations for the Mac and checks them in a
# scratch library (never a real one): src-tauri/gen/apple/Tests/MarginLibraryCheck.swift.
set -eu
here="$(cd "$(dirname "$0")/.." && pwd)"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/src"
cp "$here/src-tauri/gen/apple/Sources/app/MarginLibrary.swift" "$out/src/MarginLibrary.swift"
cp "$here/src-tauri/gen/apple/Tests/MarginLibraryCheck.swift" "$out/src/main.swift"
xcrun swiftc -swift-version 5 -target arm64-apple-macos13.0 "$out/src/MarginLibrary.swift" "$out/src/main.swift" -o "$out/check"
"$out/check"
