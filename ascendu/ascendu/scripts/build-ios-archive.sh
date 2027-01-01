#!/bin/bash
set -euo pipefail

if [[ -n "${CM_BUILD_ID:-}" || -n "${PROJECT_BUILD_NUMBER:-}" ]]; then
  # Use the project-wide counter shared by both signed workflows. Apple has
  # already accepted build 52 from the earlier numbering scheme.
  project_build_number="${PROJECT_BUILD_NUMBER:-}"
  build_offset="${LUMORA_IOS_BUILD_OFFSET:-52}"
  if [[ ! "$project_build_number" =~ ^[1-9][0-9]{0,8}$ || ! "$build_offset" =~ ^[1-9][0-9]{0,8}$ ]] || (( build_offset < 52 )); then
    echo "Expected a positive Codemagic PROJECT_BUILD_NUMBER and an iOS build offset of at least 52." >&2
    exit 1
  fi
  build_number=$((build_offset + project_build_number))
else
  build_number="${BUILD_NUMBER:-}"
  if [[ ! "$build_number" =~ ^[1-9][0-9]*$ ]]; then
    echo "Set BUILD_NUMBER to a positive iOS build number when archiving outside Codemagic." >&2
    exit 1
  fi
fi
echo "Archiving Lumora and Live Activity with CFBundleVersion $build_number."

out_dir="$PWD/ios/App/build/ios"
archive="$out_dir/App.xcarchive"
export_plist="$out_dir/ExportOptions.plist"
mkdir -p "$out_dir/ipa"
team="$(node scripts/check-ios-signing.mjs prepare "$export_plist")"
app_profile="$(/usr/libexec/PlistBuddy -c 'Print :provisioningProfiles:com.lumorastudy.app' "$export_plist")"
extension_profile="$(/usr/libexec/PlistBuddy -c 'Print :provisioningProfiles:com.lumorastudy.app.LiveActivity' "$export_plist")"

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
node scripts/check-ios-signing.mjs verify-ipa "$1" "$export_plist" "$build_number"
