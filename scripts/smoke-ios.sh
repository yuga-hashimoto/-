#!/usr/bin/env bash
# シミュレーターに入れて起動し、落ちずに動いていることと画面を確かめる
set -euo pipefail
app=io.github.yugahashimoto.zuretore
mkdir -p smoke

device=$(xcrun simctl list devices available -j | python3 -c "
import json, sys
all = [d for r, ds in json.load(sys.stdin)['devices'].items() if 'iOS' in r for d in ds if d['name'].startswith('iPhone')]
print(all[-1]['udid'])")
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$1"
pid=$(xcrun simctl launch "$device" "$app" | awk '{print $2}')
sleep 20
xcrun simctl io "$device" screenshot smoke/1-welcome.png
kill -0 "$pid" || { echo '起動後に落ちました' >&2; exit 1; }

# 中身が出ていることを色の数で、崩れずに1画面へ収まっていることを「横長の紺のボタンが見えるか」で確かめる
sips -s format bmp -Z 400 smoke/1-welcome.png --out smoke/small.bmp >/dev/null
python3 scripts/check-welcome.py smoke/small.bmp
rm smoke/small.bmp
echo "起動を確認しました"
