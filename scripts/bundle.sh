#!/bin/sh
# Builds build/BloodCast.app. Usage: scripts/bundle.sh [--debug]
#
# Signed ad hoc unless SIGN_IDENTITY names a certificate. macOS ties screen recording permission and
# Keychain access to the signature, so with ad hoc signing it asks again after every build.
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
mode=--release; [ "${1:-}" = --debug ] && mode=
app=build/BloodCast.app
scripts/native.sh
blood build app -o build/bloodcast $mode
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Frameworks" "$app/Contents/Resources"
cp build/bloodcast "$app/Contents/MacOS/BloodCast"
cp app/lib/libBloodCastMedia.dylib "$app/Contents/Frameworks/"
strip -x "$app/Contents/Frameworks/libBloodCastMedia.dylib" 2>/dev/null || true
cp app/Info.plist "$app/Contents/Info.plist"
[ -f assets/AppIcon.icns ] && cp assets/AppIcon.icns "$app/Contents/Resources/"
cp LICENSE THIRD_PARTY.md "$app/Contents/Resources/" 2>/dev/null || true
id=${SIGN_IDENTITY:--}
# The hardened runtime needs a real certificate: it refuses libraries from another or no team.
if [ "$id" = - ]; then set -- --force --timestamp=none; else set -- --force --timestamp --options runtime; fi
codesign "$@" --sign "$id" "$app/Contents/Frameworks/libBloodCastMedia.dylib"
codesign "$@" --entitlements app/BloodCast.entitlements --sign "$id" "$app"
codesign --verify --strict "$app"
echo "Built $app ($(du -sh "$app" | cut -f1 | tr -d ' '))"
