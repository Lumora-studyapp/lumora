#!/bin/bash
set -euo pipefail
app=build/Build/Products/Debug-iphonesimulator/App.app
out=build/simulator-check
mkdir -p "$out"
device="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; devices=json.load(sys.stdin)["devices"]; print(next(d["udid"] for runtime, group in reversed(list(devices.items())) if ".iOS-" in runtime for d in group if d.get("isAvailable") and d["name"].startswith("iPhone")))')"
if ! xcrun simctl list devices booted | grep -Fq "$device"; then xcrun simctl boot "$device"; fi
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
xcrun simctl launch "$device" com.lumora.app
xcrun swiftc scripts/check-simulator-screen.swift -o "$out/check-screen"
for attempt in {1..12}; do
  sleep 3
  xcrun simctl io "$device" screenshot "$out/launch.png"
  if "$out/check-screen" "$out/launch.png"; then
    echo 'Lumora onboarding is visible in the iOS simulator.'
    exit 0
  fi
done
echo 'The iOS simulator did not render onboarding. Inspect the launch.png artifact.' >&2
exit 1
