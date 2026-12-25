import type { Pt } from './ink';
import type { Rng } from '../core/rng';

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function polygonArea(p: readonly Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function polygonCentroid(p: readonly Pt[]): Pt {
  const area = polygonArea(p);
  let x = 0;
  let y = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const c = a.x * b.y - b.x * a.y;
    x += (a.x + b.x) * c;
    y += (a.y + b.y) * c;
  }
  return { x: x / (6 * area), y: y / (6 * area) };
}

export function pointInPolygon(q: Pt, p: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i];
    const b = p[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** 直線 n·p = c の、n·p > c 側に入る面積の割合 0..1 */
export function areaRatio(p: readonly Pt[], n: Pt, c: number): number {
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const da = n.x * a.x + n.y * a.y - c;
    const db = n.x * b.x + n.y * b.y - c;
    if (da > 0) out.push(a);
    if (da > 0 !== db > 0) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out.length < 3 ? 0 : Math.abs(polygonArea(out) / polygonArea(p));
}

/** 向き n の直線のうち、n 側の面積がちょうど ratio になる位置 c を求める */
export function solveCut(p: readonly Pt[], n: Pt, ratio: number): number {
  const v = p.map((q) => n.x * q.x + n.y * q.y);
  let lo = Math.min(...v);
  let hi = Math.max(...v);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (areaRatio(p, n, mid) > ratio) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 有機的なかたまり。中心からの距離だけをゆらすので、必ず自己交差しない */
export function blob(rng: Rng, cx: number, cy: number, radius: number, wobble: number): Pt[] {
  const waves = [2, 3, 4, 5].map((k) => ({ k, a: (rng.range(0.4, 1) * wobble) / Math.sqrt(k), f: rng.range(0, Math.PI * 2) }));
  const n = 96;
  const raw = Array.from({ length: n }, (_, i) => {
    const th = (i / n) * Math.PI * 2;
    const r = Math.max(0.35, waves.reduce((s, w) => s + w.a * Math.cos(w.k * th + w.f), 1));
    return { x: Math.cos(th) * r, y: Math.sin(th) * r };
  });
  const xs = raw.map((p) => p.x);
  const ys = raw.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = (radius * 2) / Math.max(x1 - x0, y1 - y0);
  return raw.map((p) => ({ x: cx + (p.x - (x0 + x1) / 2) * k, y: cy + (p.y - (y0 + y1) / 2) * k }));
}

/** 通過点をなめらかにつなぐ(Catmull-Rom) */
export function smooth(pts: readonly Pt[], per = 16): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function pathLength(pts: readonly Pt[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

/** 線を長さで n 等分した点に置きなおす */
export function resample(pts: readonly Pt[], n: number): Pt[] {
  const total = pathLength(pts);
  if (total === 0) return Array.from({ length: n }, () => pts[0]);
  const out: Pt[] = [pts[0]];
  let seg = 1;
  let walked = 0;
  for (let k = 1; k < n - 1; k++) {
    const goal = (total * k) / (n - 1);
    while (seg < pts.length - 1 && walked + dist(pts[seg - 1], pts[seg]) < goal) {
      walked += dist(pts[seg - 1], pts[seg]);
      seg++;
    }
    const d = dist(pts[seg - 1], pts[seg]);
    const t = d === 0 ? 0 : (goal - walked) / d;
    out.push({ x: pts[seg - 1].x + (pts[seg].x - pts[seg - 1].x) * t, y: pts[seg - 1].y + (pts[seg].y - pts[seg - 1].y) * t });
  }
  out.push(pts[pts.length - 1]);
  return out;
}
