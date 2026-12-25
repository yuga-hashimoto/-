#!/usr/bin/env bash
# APK を入れて起動し、画面の中身(WebView の文字)が本当に出ているかを確かめる
set -euo pipefail
app=io.github.yugahashimoto.zuretore
mkdir -p smoke

# $1 の文字が画面に出るまで待ち、その中心座標を返す
find_text() {
  for _ in $(seq 40); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    adb pull -q /sdcard/ui.xml smoke/ui.xml >/dev/null 2>&1 || true
    pos=$(python3 - "$1" <<'PY'
import re, sys
try: xml = open('smoke/ui.xml', encoding='utf8').read()
except OSError: sys.exit()
for node in re.findall(r'<node [^>]*>', xml):
    if sys.argv[1] in node:
        x0, y0, x1, y1 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups())
        print((x0 + x1) // 2, (y0 + y1) // 2)
        break
PY
)
    if [ -n "$pos" ]; then echo "$pos"; return; fi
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
adb shell pidof "$app"
echo "起動を確認しました"
