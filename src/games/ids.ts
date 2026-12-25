export const GAME_IDS = ['clock', 'cups', 'sound', 'rhythm', 'color', 'ghost', 'balance', 'cut', 'path', 'firefly'] as const;
export type GameId = (typeof GAME_IDS)[number];
