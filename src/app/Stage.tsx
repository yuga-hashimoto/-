import { useEffect, useRef } from 'react';
import { H, INK, W, type G, type Pt } from '../draw/ink';
import type { Phase, Scene } from '../games/types';

interface Props {
  scene: Scene;
  phase: Phase;
  ring: number;
  onRing(r: number): void;
  onDark(dark: boolean): void;
}

/** 360×440 の決まった座標で描き、画面の大きさに合わせて拡大する */
export function Stage({ scene, phase, ring, onRing, onDark }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ phase, ring, onRing, onDark, since: performance.now() });
  const finger = useRef<number | null>(null);

  useEffect(() => {
    const l = live.current;
    if (l.phase !== phase) l.since = performance.now();
    Object.assign(l, { phase, ring, onRing, onDark });
  });

  useEffect(() => {
    // 片づけのあとに大きさの知らせが届くことがあるので、ref ではなく要素そのものを持っておく
    const [frame, el] = [box.current!, canvas.current!];
    const g = el.getContext('2d') as G;
    let scale = 1;
    const fit = () => {
      const r = frame.getBoundingClientRect();
      const css = Math.min(r.width / W, r.height / H);
      const dpr = Math.min(3, devicePixelRatio || 1);
      el.style.width = `${W * css}px`;
      el.style.height = `${H * css}px`;
      el.width = Math.round(W * css * dpr);
      el.height = Math.round(H * css * dpr);
      scale = css * dpr;
    };
    const ro = new ResizeObserver(fit);
    ro.observe(frame);
    fit();
    let raf = 0;
    let wasDark: boolean | null = null;
    const loop = () => {
      const l = live.current;
      const dark = scene.dark();
      if (dark !== wasDark) l.onDark((wasDark = dark));
      const now = performance.now();
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      // 重ね刷りの計算のため、透明ではなく紙(夜は夜空)の色で塗る
      g.fillStyle = dark ? INK.night : INK.paper;
      g.fillRect(0, 0, W, H);
      g.save();
      scene.draw(g, { now: now / 1000, t: (now - l.since) / 1000, phase: l.phase, ring: l.ring });
      g.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [scene]);

  const at = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  return (
    <div className="stage" ref={box}>
      <canvas
        ref={canvas}
        onPointerDown={(e) => {
          if (finger.current !== null && !(phase === 'play' && scene.multi)) return;
          finger.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (phase === 'play') scene.down?.(at(e));
          else if (phase === 'ring') onRing(scene.ringAt(at(e)));
        }}
        onPointerMove={(e) => {
          if (finger.current !== e.pointerId) return;
          if (phase === 'play') scene.move?.(at(e));
          else if (phase === 'ring') onRing(scene.ringAt(at(e)));
        }}
        onPointerUp={(e) => {
          if (finger.current !== e.pointerId) return;
          finger.current = null;
          if (phase === 'play') scene.up?.(at(e));
        }}
        onPointerCancel={(e) => {
          if (finger.current !== e.pointerId) return;
          finger.current = null;
          if (phase === 'play') scene.up?.(at(e));
        }}
      />
    </div>
  );
}
