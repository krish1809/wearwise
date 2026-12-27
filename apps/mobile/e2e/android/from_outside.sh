#!/usr/bin/env bash
# Opens WearWise from outside, which the other journeys can't do. Two links are shared as another
# Android app does it: the first starts the app, signed out; the second arrives while it's open.
# Then the icon's shortcuts: Android has all three, and one opens its page. It also offers the
# home screen widget. Last, a reminder that's turned on is really waiting in the phone.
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

menu="$(adb shell dumpsys shortcut)"
for id in add-item today log-wear; do
  grep -q "id=$id\b" <<< "$menu" || { echo "Android doesn't have the $id shortcut"; exit 1; }
done
widgets="$(adb shell dumpsys appwidget)"
grep -q "$app/.*TodayProvider" <<< "$widgets" || { echo "Android doesn't have the widget"; exit 1; }
adb shell am force-stop "$app"
adb shell am start -W -a android.intent.action.VIEW -d wearwise://shortcut/log-wear -n "$app/.MainActivity"
maestro test "$here/shortcut.yaml" --test-output-dir shortcut

maestro test "$here/../reminders.yaml" --test-output-dir reminders
alarms="$(adb shell dumpsys alarm)"
grep -q "expo.modules.notifications.NOTIFICATION_EVENT" <<< "$alarms" || { echo "Android has no reminder waiting"; exit 1; }
