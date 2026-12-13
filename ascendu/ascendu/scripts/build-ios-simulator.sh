#!/bin/bash
set -euo pipefail

log=build/simulator-check/xcodebuild.log
mkdir -p "$(dirname "$log")"

{
  xcodebuild -version &&
  xcodebuild \
    -project ios/App/App.xcodeproj \
    -scheme App \
    -configuration Debug \
    -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath build \
    CODE_SIGNING_ALLOWED=YES \
    CODE_SIGN_IDENTITY='-' \
    CODE_SIGN_ENTITLEMENTS='' \
    "$@" \
    build
} 2>&1 | tee "$log" || {
  status=$?
  printf '\nXcode failed with status %s. First unique compiler errors:\n' "$status"
  awk '/(^|[[:space:]])(fatal )?error:/ && !seen[$0]++ { print; if (++count == 15) exit }' "$log"
  printf 'Full Xcode log: %s\n' "$log"
  exit "$status"
}
