import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { getSave } from './store';

const native = Capacitor.isNativePlatform();

/** 振動を出せるか。iPhone のブラウザには振動のしくみがない */
export const canBuzz = native || 'vibrate' in navigator;

export function buzz(strength: 'light' | 'medium' | 'heavy' = 'medium'): void {
  if (!getSave().settings.haptics) return;
  if (native) {
    const style = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }[strength];
    void Haptics.impact({ style }).catch(() => {});
    return;
  }
  navigator.vibrate?.({ light: 12, medium: 28, heavy: 55 }[strength]);
}

/** ズレを触って感じる: 2回の振動の間隔がズレの大きさ。ピタリなら1回に重なる */
export function buzzGap(ratio: number): void {
  buzz('heavy');
  if (ratio > 0.2) setTimeout(() => buzz('medium'), 60 + Math.min(3, ratio) * 110);
}
