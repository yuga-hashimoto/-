// アイコンと起動画面を作る。絵柄は「自信の輪の中で、あなたと正解が重なりかけている」
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import sharp from 'sharp';

const PAPER = '#EDF0EA';
/** ピンクと青を重ね刷りした色 */
const BOTH = '#0A2487';

/** 100×100 の座標。k は中心からの倍率 */
const mark = (k) => `
  <g transform="translate(50 50) scale(${k}) translate(-50 -50)">
    <clipPath id="c"><circle cx="41" cy="46" r="21"/></clipPath>
    <circle cx="50" cy="50" r="40" fill="#FFE21A"/>
    <circle cx="41" cy="46" r="21" fill="#FF4AA6"/>
    <circle cx="59" cy="54" r="21" fill="#0A7BD0"/>
    <circle cx="59" cy="54" r="21" fill="${BOTH}" clip-path="url(#c)"/>
  </g>`;
const svg = (body, bg) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1024" height="1024">${bg ? `<rect width="100" height="100" fill="${bg}"/>` : ''}${body}</svg>`,
  );
const mono = `
  <g transform="translate(50 50) scale(0.6) translate(-50 -50)" fill="none" stroke="#000" stroke-width="6">
    <circle cx="50" cy="50" r="40"/><circle cx="41" cy="46" r="18"/><circle cx="59" cy="54" r="18" fill="#000"/>
  </g>`;

async function png(path, source, size, flat = false) {
  mkdirSync(dirname(path), { recursive: true });
  let img = sharp(source).resize(size, size);
  if (flat) img = img.flatten({ background: PAPER }).removeAlpha();
  writeFileSync(path, await img.png({ compressionLevel: 9, palette: size > 600 }).toBuffer());
}

const full = svg(mark(1.02), PAPER);
await png('public/icons/icon-192.png', full, 192);
await png('public/icons/icon-512.png', full, 512);
await png('public/icons/icon-maskable-512.png', svg(mark(0.8), PAPER), 512);
await png('public/icons/apple-touch-icon.png', svg(mark(0.9), PAPER), 180, true);

const res = 'android/app/src/main/res';
const round = svg(`<circle cx="50" cy="50" r="50" fill="${PAPER}"/>${mark(0.92)}`);
for (const [dpi, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  await png(`${res}/mipmap-${dpi}/ic_launcher.png`, round, 48 * k);
  await png(`${res}/mipmap-${dpi}/ic_launcher_round.png`, round, 48 * k);
  await png(`${res}/mipmap-${dpi}/ic_launcher_foreground.png`, svg(mark(0.62)), 108 * k);
  await png(`${res}/mipmap-${dpi}/ic_launcher_monochrome.png`, svg(mono), 108 * k);
}

const ios = 'ios/App/App/Assets.xcassets';
await png(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, svg(mark(0.94), PAPER), 1024, true);
await png(`${ios}/Splash.imageset/splash.png`, svg(mark(0.16), PAPER), 2732, true);
