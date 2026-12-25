import { getSave } from './store';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** ブラウザの制限で、音は指でさわった瞬間に有効化する必要がある */
export function unlockAudio(): void {
  if (!ctx) {
    try {
      // iPhone の消音スイッチが入っていても、音のゲームが成立するようにする
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') void ctx.resume();
}

function voice(type: OscillatorType, dest: AudioNode, when: number, dur: number, peak: number, attack = 0.008) {
  const osc = ctx!.createOscillator();
  const gain = ctx!.createGain();
  osc.type = type;
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(peak, when + attack);
  gain.gain.setValueAtTime(peak, Math.max(when + attack, when + dur - 0.08));
  gain.gain.linearRampToValueAtTime(0, when + dur);
  osc.connect(gain).connect(dest);
  osc.start(when);
  osc.stop(when + dur + 0.02);
  return osc;
}

const ready = () => ctx !== null && master !== null && getSave().settings.sound;

export function tone(freq: number, dur = 0.12, peak = 0.35, type: OscillatorType = 'triangle', delay = 0): void {
  if (!ready()) return;
  voice(type, master!, ctx!.currentTime + delay, dur, peak).frequency.value = freq;
}

export const sfx = {
  tap: () => tone(520, 0.05, 0.18),
  start: () => tone(660, 0.09, 0.25),
  tick: () => tone(1250, 0.03, 0.22, 'square'),
  thump: () => {
    if (!ready()) return;
    const osc = voice('sine', master!, ctx!.currentTime, 0.14, 0.8, 0.004);
    osc.frequency.setValueAtTime(190, ctx!.currentTime);
    osc.frequency.exponentialRampToValueAtTime(70, ctx!.currentTime + 0.12);
  },
  /** 版が紙に当たる音。1枚ごとに少しずつ高くなる */
  press: (n: number) => {
    sfx.thump();
    tone(392 * 2 ** ([0, 2, 4, 7, 12][Math.min(n, 5) - 1] / 12), 0.3, 0.2);
  },
  chime: () => {
    tone(880, 0.35, 0.22, 'sine');
    tone(1320, 0.5, 0.14, 'sine', 0.05);
  },
};

/**
 * 種明かしの音。あなたの音と正解の音を同時に鳴らす。
 * ズレが小さいほど1つの音にとけ、大きいほど濁る。
 */
export function gapChord(ratio: number, sign: number): void {
  if (!ready()) return;
  const semis = Math.min(3, ratio) * 0.75 * (sign < 0 ? -1 : 1);
  for (const [f, delay] of [[440, 0], [440 * 2 ** (semis / 12), 0.28]] as const) {
    tone(f, 1.3 - delay, 0.2, 'triangle', delay);
    tone(f * 1.5, 1.3 - delay, 0.09, 'sine', delay);
  }
  if (ratio <= 0.2) for (const [i, f] of [880, 1100, 1320, 1760].entries()) tone(f, 0.4, 0.13, 'sine', 0.35 + i * 0.07);
}

/** 音の高さ 0..1 を周波数に。2オクターブぶん */
export const pitchToHz = (y: number) => 220 * 2 ** (y * 2);

/** なめらかに上下する音を鳴らす。止める関数を返す */
export function glide(contour: (u: number) => number, dur: number, noise = 0): () => void {
  if (!ready()) return () => {};
  const t0 = ctx!.currentTime + 0.03;
  const n = 160;
  const curve = Float32Array.from({ length: n }, (_, i) => pitchToHz(contour(i / (n - 1))));
  const osc = voice('triangle', master!, t0, dur, 0.42, 0.03);
  osc.frequency.setValueCurveAtTime(curve, t0, dur);
  let src: AudioBufferSourceNode | null = null;
  if (noise > 0) {
    const buf = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * dur), ctx!.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * noise;
    src = ctx!.createBufferSource();
    src.buffer = buf;
    src.connect(master!);
    src.start(t0);
  }
  return () => {
    try {
      osc.stop();
      src?.stop();
    } catch {
      // すでに鳴り終わっている
    }
  };
}
