// アプリ内で使う文字だけを抜き出した軽量フォントを public/fonts に作る
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';

const chars = new Set();
for (let c = 0x20; c < 0x7f; c++) chars.add(String.fromCodePoint(c));
for (let c = 0x3041; c <= 0x30ff; c++) chars.add(String.fromCodePoint(c));
for (const c of '、。・「」『』〜ー…！？％＋－±×→←↑↓○●◎△▲▼※：（）　') chars.add(c);
for (const f of readdirSync('src', { recursive: true })) {
  if (/\.(tsx?|css)$/.test(f)) for (const c of readFileSync(`src/${f}`, 'utf8')) chars.add(c);
}
const text = [...chars].join('');
const base = 'node_modules/@expo-google-fonts';
const fonts = {
  dela: `${base}/dela-gothic-one/400Regular/DelaGothicOne_400Regular.ttf`,
  biz: `${base}/biz-udpgothic/400Regular/BIZUDPGothic_400Regular.ttf`,
  'biz-bold': `${base}/biz-udpgothic/700Bold/BIZUDPGothic_700Bold.ttf`,
};
mkdirSync('public/fonts', { recursive: true });
for (const [name, path] of Object.entries(fonts)) {
  const out = await subsetFont(readFileSync(path), text, { targetFormat: 'woff2' });
  writeFileSync(`public/fonts/${name}.woff2`, out);
  console.log(`${name}.woff2 ${(out.length / 1024).toFixed(0)}KB (${chars.size} glyphs)`);
}
