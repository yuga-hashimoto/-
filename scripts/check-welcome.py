"""はじめの画面の画像(BMP)を調べる。色が出ていて、「ためしに1問」のボタンが見えていれば正常"""
import sys

data = open(sys.argv[1], 'rb').read()
start = int.from_bytes(data[10:14], 'little')
width = int.from_bytes(data[18:22], 'little')
height = abs(int.from_bytes(data[22:26], 'little', signed=True))
step = int.from_bytes(data[28:30], 'little') // 8
stride = (width * step + 3) // 4 * 4


def row(y):
    line = data[start + y * stride:]
    return [(line[x * step + 2], line[x * step + 1], line[x * step]) for x in range(width)]


pink = blue = widest = 0
for y in range(height):
    run = 0
    for r, g, b in row(y):
        pink += r > 200 and g < 130 and 120 < b < 210
        blue += b > 100 and r < 60
        run = run + 1 if r < 60 and g < 70 and b > 90 else 0
        widest = max(widest, run)

print(f'ピンク {pink} 青 {blue} 紺の横幅 {widest}/{width}')
if pink < 50 or blue < 200:
    sys.exit('画面の中身が表示されていません')
if widest < width * 0.7:
    sys.exit('ボタンが見えません。はじめの画面のレイアウトが崩れています')
