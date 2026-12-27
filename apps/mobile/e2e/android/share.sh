#!/usr/bin/env bash
# Shares two links into WearWise the way another Android app does: the first starts the app,
# signed out; the second arrives while it's open.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app=dev.wearwise.app.dev
mkdir -p "$1" && cd "$1"

share() {
  adb shell "am start -W -a android.intent.action.SEND -t text/plain -p $app --es android.intent.extra.TEXT '$1'"
}

adb shell pm clear "$app"
share "Slim navy chinos https://shop.example.com/p/1"
maestro test "$here/share_first.yaml" --test-output-dir first
share "https://shop.example.com/p/2"
maestro test "$here/share_second.yaml" --test-output-dir second
