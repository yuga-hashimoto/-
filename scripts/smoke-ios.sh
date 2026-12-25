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

# 画面が真っ白(中身が出ていない)でないことを、色の数で見分ける
sips -s format bmp -Z 200 smoke/1-welcome.png --out smoke/small.bmp >/dev/null
python3 - <<'PY'
data = open('smoke/small.bmp', 'rb').read()
start = int.from_bytes(data[10:14], 'little')
step = int.from_bytes(data[28:30], 'little') // 8
px = [data[i:i + 3] for i in range(start, len(data) - 3, step)]
pink = sum(1 for b, g, r in px if r > 200 and g < 130 and 120 < b < 210)
blue = sum(1 for b, g, r in px if b > 100 and r < 60)
print('ピンク', pink, '青', blue)
assert pink > 50 and blue > 200, '画面の中身が表示されていません'
PY
rm smoke/small.bmp
echo "起動を確認しました"
