#!/bin/sh
# Puts build/BloodCast.app into build/BloodCast-VERSION.dmg. Build the app first with scripts/bundle.sh.
set -eu
cd "$(dirname "$0")/.."
app=build/BloodCast.app
[ -d "$app" ] || { echo "Run scripts/bundle.sh first." >&2; exit 1; }
version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
dmg=build/BloodCast-$version.dmg
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp -R "$app" "$stage/"
ln -s /Applications "$stage/Applications"
rm -f "$dmg"
hdiutil create -quiet -volname BloodCast -srcfolder "$stage" -fs HFS+ -format UDZO "$dmg"
[ -z "${SIGN_IDENTITY:-}" ] || codesign --force --timestamp --sign "$SIGN_IDENTITY" "$dmg"
hdiutil verify -quiet "$dmg"
echo "Built $dmg ($(du -h "$dmg" | cut -f1 | tr -d ' '))"
