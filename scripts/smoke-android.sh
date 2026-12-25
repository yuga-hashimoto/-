#!/usr/bin/env bash
# APK を入れて起動し、画面の中身(WebView の文字)が本当に出ているかを確かめる
set -euo pipefail
app=io.github.yugahashimoto.zuretore
mkdir -p smoke

# 画面の部品のうち $1 を含むものの中心座標を返す(なければ何も返さない)
center_of() {
  python3 - "$1" <<'PY'
import re, sys
try: xml = open('smoke/ui.xml', encoding='utf8').read()
except OSError: sys.exit()
for node in re.findall(r'<node [^>]*>', xml):
    if sys.argv[1] in node:
        x0, y0, x1, y1 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups())
        print((x0 + x1) // 2, (y0 + y1) // 2)
        break
PY
}

# $1 の文字が画面に出るまで待ち、その中心座標を返す
find_text() {
  for _ in $(seq 40); do
    rm -f smoke/ui.xml
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    adb pull -q /sdcard/ui.xml smoke/ui.xml >/dev/null 2>&1 || true
    pos=$(center_of "$1")
    if [ -n "$pos" ]; then echo "$pos"; return; fi
    # 起動直後のエミュレーターは、ホーム画面などが「応答していません」を出してアプリを覆うことがある。
    # このアプリ以外の警告なら「待つ」を押して閉じる
    if [ -n "$(center_of "isn't responding")" ] && [ -z "$(center_of 'ズレトレ isn')" ]; then
      wait_pos=$(center_of 'resource-id="android:id/aerr_wait"')
      [ -z "$wait_pos" ] || adb shell input tap $wait_pos >&2
    fi
    sleep 2
  done
  echo "画面に「$1」が出ません" >&2
  adb exec-out screencap -p > smoke/failed.png || true
  adb logcat -d -t 300 > smoke/logcat.txt || true
  return 1
}

adb install -r "$1"
adb shell am start -W -n "$app/.MainActivity"
pos=$(find_text 'ためしに1問')
sleep 1
adb exec-out screencap -p > smoke/1-welcome.png
adb shell input tap $pos
pos=$(find_text 'はじめる')
adb shell input tap $pos
find_text 'ここで切る' >/dev/null
adb exec-out screencap -p > smoke/2-play.png

# 毎日のお知らせを入れると、端末に予約が入ることを確かめる
adb shell pm grant "$app" android.permission.POST_NOTIFICATIONS
tap() { pos=$(find_text "$1"); adb shell input tap $pos; }
tap 'やめる'
tap '説明をとばす'
tap '設定'
tap '毎日のお知らせ'
find_text '知らせる時刻' >/dev/null
adb exec-out screencap -p > smoke/3-settings.png
for _ in $(seq 10); do
  adb shell dumpsys alarm > smoke/alarm.txt
  alarms=$(grep -c "Alarm{.*$app" smoke/alarm.txt || true)
  [ "$alarms" -eq 0 ] || break
  sleep 1
done
echo "お知らせの予約: ${alarms}件"
[ "$alarms" -gt 0 ]
tap '作品集'
find_text 'まだ刷っていない絵' >/dev/null
adb exec-out screencap -p > smoke/4-prints.png
adb shell pidof "$app"
echo "起動を確認しました"
