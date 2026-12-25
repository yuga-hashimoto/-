import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { GAME_IDS, type GameId } from '../games/ids';
import type { Trial } from './stats';

export interface DailyTrial {
  g: GameId;
  gap: number;
  ring: number;
  score: number;
  caught: boolean;
}

export interface Settings {
  sound: boolean;
  haptics: boolean;
  /** 色を見分けにくい人向けに、色のゲームを日替わりから外す */
  skipColor: boolean;
  /** 毎日のお知らせの時刻('20:00')。null なら知らせない。アプリ版だけ */
  reminder: string | null;
}

export interface Save {
  v: 1;
  onboarded: boolean;
  trials: Trial[];
  levels: Partial<Record<GameId, number>>;
  daily: Record<string, DailyTrial[]>;
  /** ゲームごとの「ピタリ!」の通算。古い記録を捨てても減らないよう、別に数える */
  pita: Partial<Record<GameId, number>>;
  settings: Settings;
}

/** まだ1問も答えていない日 */
export const NO_TRIALS: DailyTrial[] = [];

const KEY = 'zuretore-save';
const PER_GAME = 200;

export const emptySave = (): Save => ({
  v: 1,
  onboarded: false,
  trials: [],
  levels: {},
  daily: {},
  pita: {},
  settings: { sound: true, haptics: true, skipColor: false, reminder: null },
});

/** 読めない記録が1つ混ざっただけで、画面が作れなくなるのを防ぐ */
const readable = (t: Partial<Trial> | null) => !!t && GAME_IDS.includes(t.g as GameId) && [t.gap, t.ring, t.score].every(Number.isFinite);

function readableDays(daily: unknown): Save['daily'] {
  if (!daily || typeof daily !== 'object') return {};
  return Object.fromEntries(Object.entries(daily).filter(([k, t]) => /^\d{4}-\d\d-\d\d$/.test(k) && Array.isArray(t) && t.every(readable)));
}

export function parseSave(raw: string | null): Save {
  const base = emptySave();
  if (!raw) return base;
  try {
    const d = JSON.parse(raw) as Partial<Save>;
    if (d.v !== 1) return base;
    return {
      ...base,
      ...d,
      trials: Array.isArray(d.trials) ? d.trials.filter(readable) : [],
      levels: d.levels ?? {},
      daily: readableDays(d.daily),
      pita: d.pita ?? {},
      settings: { ...base.settings, ...d.settings },
    };
  } catch {
    return base;
  }
}

/** 1ゲーム200回まで。はみ出したら最初の10回は残し、11回目以降の古いものから捨てる */
export function appendTrial(trials: readonly Trial[], t: Trial): Trial[] {
  const next = [...trials, t];
  const idx = next.flatMap((x, i) => (x.g === t.g ? [i] : []));
  if (idx.length > PER_GAME) next.splice(idx[10], 1);
  return next;
}

let state = emptySave();
const listeners = new Set<() => void>();

function readLocal(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // プライベートブラウズなど、保存できない環境でも遊べるようにする
  }
}

export async function loadSave(): Promise<void> {
  // アプリ版は OS に消されにくい領域を正とする
  const raw = Capacitor.isNativePlatform() ? ((await Preferences.get({ key: KEY })).value ?? readLocal()) : readLocal();
  state = parseSave(raw);
}

export function getSave(): Save {
  return state;
}

export function update(fn: (s: Save) => Save): void {
  state = fn(state);
  const raw = JSON.stringify(state);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // 保存できなくても、開いているあいだは続けられる
  }
  if (Capacitor.isNativePlatform()) void Preferences.set({ key: KEY, value: raw });
  for (const l of listeners) l();
}

export function useSave(): Save {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getSave);
}

export const levelOf = (s: Save, g: GameId) => s.levels[g] ?? 1;

export function excludedGames(s: Settings): GameId[] {
  const out: GameId[] = [];
  if (!s.sound) out.push('sound');
  if (s.skipColor) out.push('color');
  return out;
}
