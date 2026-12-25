import { balance } from './balance';
import { clock } from './clock';
import { color } from './color';
import { cups } from './cups';
import { cut } from './cut';
import { firefly } from './firefly';
import { ghost } from './ghost';
import type { GameId } from './ids';
import { path } from './path';
import { rhythm } from './rhythm';
import { sound } from './sound';
import type { GameDef } from './types';

export const GAMES: Record<GameId, GameDef> = { clock, cups, sound, rhythm, color, ghost, balance, cut, path, firefly };

export const twistAt = (g: GameDef, level: number) => g.twists.filter((t) => t.level <= level).at(-1) ?? null;
export const nextTwist = (g: GameDef, level: number) => g.twists.find((t) => t.level > level) ?? null;
