import type { Rng } from '../core/rng';
import type { G, Pt } from '../draw/ink';
import type { GameId } from './ids';

export type Phase = 'play' | 'ring' | 'reveal';

export interface Frame {
  /** 秒。ゲーム中で共通の時計 */
  now: number;
  /** いまの段階に入ってからの秒数 */
  t: number;
  phase: Phase;
  ring: number;
}

export interface Action {
  label: string;
  primary?: boolean;
  disabled?: boolean;
  run(): void;
}

/** 場面から画面側への窓口 */
export interface Host {
  now(): number;
  prompt(s: string): void;
  actions(a: Action[]): void;
  /** 答えが決まった。自信の輪の段階へ進む */
  submit(): void;
}

export interface Verdict {
  gap: number;
  bias: number | null;
}

export interface Scene {
  /** いま夜の画面か(まわりの色も合わせる) */
  dark(): boolean;
  /** 見せている・計っている最中か。このとき画面が隠れたら、公平にならないのではじめからやり直す */
  busy?(): boolean;
  /** 2本の指で同時にさわるゲームか */
  multi?: boolean;
  start(): void;
  draw(g: G, f: Frame): void;
  down?(p: Pt): void;
  move?(p: Pt): void;
  up?(p: Pt): void;
  /** スペースキーでも操作できるゲーム用 */
  key?(): void;
  /** 指の位置から輪の大きさを決める(gap と同じ単位) */
  ringAt(p: Pt): number;
  verdict(): Verdict;
  /** 「7.0秒のところ 7.6秒」のような、具体的な種明かし */
  explain(): string;
  /** 種明かしの段階に入ったときに1度だけ呼ばれる */
  reveal?(): void;
  dispose?(): void;
}

export interface Twist {
  level: number;
  label: string;
}

export interface GameDef {
  id: GameId;
  name: string;
  /** 使う感覚 */
  sense: string;
  /** あそびかた。1〜2文 */
  how: string;
  /** ふつうの人のズレの目安。採点と輪の最大値の基準になる */
  tol: number;
  unit: '％' | 'ポイント';
  /** 種明かしの動きの長さ(秒) */
  revealTime: number;
  /** レベルで増える変化。level の昇順 */
  twists: Twist[];
  createScene(rng: Rng, level: number, host: Host): Scene;
  /** 平均の向きつきズレから、その人のクセを文にする */
  habit(bias: number): string;
}

export const progressOf = (level: number) => (level - 1) / 9;
