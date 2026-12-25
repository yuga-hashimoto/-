/**
 * 見た目の約束ごと。リソグラフの「版ズレ」がこのアプリのズレそのもの。
 *   ピンク = あなた / 青 = ほんとう / 黄 = 自信の輪
 * 明るい紙の上では multiply(重ね刷り)、夜の画面では screen(光)で重ねる。
 */
export const W = 360;
export const H = 440;

export const INK = {
  paper: '#EDF0EA',
  sheet: '#F8FAF5',
  pink: '#FF4AA6',
  blue: '#0A7BD0',
  yellow: '#FFE21A',
  ink: '#17205A',
  soft: '#5C648F',
  line: '#C6CCD2',
  night: '#141A47',
  nightSoft: '#8E97CF',
  nightBlue: '#4FB6FF',
  nightPink: '#FF6DB8',
} as const;

export type G = CanvasRenderingContext2D;
export interface Pt {
  x: number;
  y: number;
}

export const DISPLAY = "'Dela', 'BIZ', sans-serif";
export const BODY = "'BIZ', sans-serif";

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const easeInOut = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
/** すこし行きすぎてから止まる(版がカチッとはまる動き) */
export const snap = (t: number) => {
  const u = clamp(t, 0, 1) - 1;
  return 1 + 2.4 * u ** 3 + 1.4 * u ** 2;
};

export function text(
  g: G,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  o: { font?: string; weight?: number; align?: CanvasTextAlign; alpha?: number } = {},
): void {
  g.save();
  g.font = `${o.weight ?? 400} ${size}px ${o.font ?? BODY}`;
  g.textAlign = o.align ?? 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.globalAlpha *= o.alpha ?? 1;
  g.fillText(s, x, y);
  g.restore();
}

/** 重ね刷りで描く */
export function print(g: G, dark: boolean, fn: () => void): void {
  g.save();
  g.globalCompositeOperation = dark ? 'screen' : 'multiply';
  fn();
  g.restore();
}

let sheetCanvas: HTMLCanvasElement | null = null;

/**
 * ピンク(あなた)と青(ほんとう)だけを重ね刷りする版。
 * 下の黄色とは混ざらないので、どこに置いても色の意味が変わらない。
 */
export function plates(g: G, dark: boolean, fn: (l: G) => void): void {
  sheetCanvas ??= document.createElement('canvas');
  const c = sheetCanvas;
  if (c.width !== g.canvas.width || c.height !== g.canvas.height) {
    c.width = g.canvas.width;
    c.height = g.canvas.height;
  }
  const l = c.getContext('2d')!;
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.clearRect(0, 0, c.width, c.height);
  l.setTransform(g.getTransform());
  l.save();
  l.globalCompositeOperation = dark ? 'screen' : 'multiply';
  fn(l);
  l.restore();
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(c, 0, 0);
  g.restore();
}

export function circle(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

export function polygon(g: G, pts: readonly Pt[], close = true): void {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  if (close) g.closePath();
}

const dotCache = new Map<string, HTMLCanvasElement>();

/** 網点(ハーフトーン)の塗り */
export function halftone(g: G, color: string, step: number, radius: number): CanvasPattern {
  const k = 4;
  const key = `${color}|${step}|${radius}`;
  let c = dotCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = step * k;
    const d = c.getContext('2d')!;
    d.scale(k, k);
    d.fillStyle = color;
    for (const [x, y] of [[0, 0], [step, 0], [0, step], [step, step], [step / 2, step / 2]]) {
      d.beginPath();
      d.arc(x, y, radius, 0, Math.PI * 2);
      d.fill();
    }
    dotCache.set(key, c);
  }
  const p = g.createPattern(c, 'repeat')!;
  p.setTransform(new DOMMatrix().scale(1 / k));
  return p;
}

/** 正解の目印。色だけに頼らず、形(十字つきの輪)でも区別できるようにする */
export function truthMark(g: G, x: number, y: number, r: number, color: string): void {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 4;
  circle(g, x, y, r);
  g.stroke();
  g.beginPath();
  g.moveTo(x - r - 6, y);
  g.lineTo(x + r + 6, y);
  g.moveTo(x, y - r - 6);
  g.lineTo(x, y + r + 6);
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

export function youMark(g: G, x: number, y: number, r: number, color: string): void {
  g.save();
  g.fillStyle = color;
  circle(g, x, y, r);
  g.fill();
  g.restore();
}

export interface RulerOptions {
  y: number;
  ring: number;
  ringMax: number;
  /** 0 なら種明かし前 */
  reveal: number;
  /** あなた − 正解 */
  offset: number;
  left: string;
  right: string;
  dark?: boolean;
}

const RULER_HALF = 140;

/** 答えが1本の数直線にのるゲーム共通のものさし。中央があなたの答え */
export function ruler(g: G, o: RulerOptions): void {
  const cx = W / 2;
  const px = (v: number) => (v / o.ringMax) * RULER_HALF;
  const dark = o.dark ?? false;
  const line = dark ? INK.nightSoft : INK.soft;
  g.save();
  g.strokeStyle = line;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(cx - RULER_HALF - 12, o.y);
  g.lineTo(cx + RULER_HALF + 12, o.y);
  for (let i = -6; i <= 6; i++) {
    const x = cx + (i / 6) * RULER_HALF;
    const h = i % 3 === 0 ? 10 : 6;
    g.moveTo(x, o.y - h);
    g.lineTo(x, o.y + h);
  }
  g.stroke();
  g.restore();
  // 種明かしでは「ほんとう」の文字に場所をゆずる
  const hint = 1 - clamp(o.reveal * 4, 0, 1);
  text(g, o.left, cx - RULER_HALF - 12, o.y + 52, 12, line, { align: 'left', alpha: hint });
  text(g, o.right, cx + RULER_HALF + 12, o.y + 52, 12, line, { align: 'right', alpha: hint });
  const r = px(o.ring);
  print(g, dark, () => {
    g.fillStyle = INK.yellow;
    g.globalAlpha = dark ? 0.82 : 1;
    g.beginPath();
    g.roundRect(cx - r, o.y - 30, r * 2, 60, Math.min(12, r));
    g.fill();
  });
  const target = clamp(px(-o.offset), -RULER_HALF - 10, RULER_HALF + 10);
  const x = cx + lerp(target >= 0 ? W : -W, target, snap(o.reveal));
  const blue = dark ? INK.nightBlue : INK.blue;
  plates(g, dark, (l) => {
    const bar = (color: string, at: number) => {
      l.fillStyle = color;
      l.beginPath();
      l.roundRect(at - 5, o.y - 38, 10, 76, 5);
      l.fill();
    };
    bar(dark ? INK.nightPink : INK.pink, cx);
    if (o.reveal > 0) bar(blue, x);
  });
  text(g, 'あなた', cx, o.y - 50, 12, dark ? INK.nightPink : INK.ink, { weight: 700 });
  if (o.reveal > 0) text(g, 'ほんとう', clamp(x, 36, W - 36), o.y + 52, 12, blue, { weight: 700 });
}

export const rulerRing = (p: Pt, ringMax: number) => (Math.abs(p.x - W / 2) / RULER_HALF) * ringMax;

/** 線の答え(絵や道)につける、太さ = 自信の帯 */
export function ribbon(g: G, pts: readonly Pt[], radius: number, dark: boolean): void {
  print(g, dark, () => {
    g.strokeStyle = INK.yellow;
    g.globalAlpha = dark ? 0.75 : 1;
    g.lineWidth = Math.max(2, radius * 2);
    g.lineCap = g.lineJoin = 'round';
    polygon(g, pts, false);
    g.stroke();
  });
}

export function stroke(g: G, pts: readonly Pt[], color: string, width: number): void {
  if (pts.length < 2) return;
  g.save();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = g.lineJoin = 'round';
  polygon(g, pts, false);
  g.stroke();
  g.restore();
}
