#!/bin/bash
set -euo pipefail

out_dir="$PWD/ios/App/build/ios"
archive="$out_dir/App.xcarchive"
export_plist="$out_dir/ExportOptions.plist"
mkdir -p "$out_dir/ipa"
team="$(node scripts/check-ios-signing.mjs prepare "$export_plist")"
app_profile="$(/usr/libexec/PlistBuddy -c 'Print :provisioningProfiles:com.lumorastudy.app' "$export_plist")"
extension_profile="$(/usr/libexec/PlistBuddy -c 'Print :provisioningProfiles:com.lumorastudy.app.LiveActivity' "$export_plist")"
build_number="${LUMORA_IOS_BUILD_NUMBER:-${PROJECT_BUILD_NUMBER:-${BUILD_NUMBER:-}}}"
if [[ ! "$build_number" =~ ^[0-9]+$ ]]; then
  echo "Expected a numeric LUMORA_IOS_BUILD_NUMBER, PROJECT_BUILD_NUMBER or BUILD_NUMBER for both iOS targets." >&2
  exit 1
fi

# Use target-specific signing variables so Swift package targets retain their own signing settings.
xcodebuild archive \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$archive" \
  "LUMORA_DEVELOPMENT_TEAM=$team" \
  "LUMORA_SIGNING_STYLE=Manual" \
  "LUMORA_APP_PROFILE=$app_profile" \
  "LUMORA_LIVE_ACTIVITY_PROFILE=$extension_profile" \
  "LUMORA_CODE_SIGN_IDENTITY=Apple Distribution" \
  "CURRENT_PROJECT_VERSION=$build_number"

xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$export_plist" -exportPath "$out_dir/ipa"
set -- "$out_dir"/ipa/*.ipa
test "$#" -eq 1
test -f "$1"
node scripts/check-ios-signing.mjs verify-ipa "$1" "$export_plist"
