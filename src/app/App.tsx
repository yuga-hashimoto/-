import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { unlockAudio } from '../core/audio';
import { useSave } from '../core/store';
import { GAME_IDS, type GameId } from '../games/ids';
import { Home } from './Home';
import { Manual } from './Manual';
import { Play } from './Play';
import { Settings } from './Settings';
import { Welcome } from './Welcome';
import { go, useRoute } from './router';

export function App() {
  const { path, query } = useRoute();
  const save = useSave();
  const page = path[0] ?? '';

  useEffect(() => {
    // 音は、画面にさわった瞬間にだけ有効化できる
    addEventListener('pointerdown', unlockAudio);
    addEventListener('keydown', unlockAudio);
    return () => {
      removeEventListener('pointerdown', unlockAudio);
      removeEventListener('keydown', unlockAudio);
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = NativeApp.addListener('backButton', () => {
      const here = location.hash.replace(/^#\/?/, '');
      if (here === '' || here === 'welcome') void NativeApp.exitApp();
      else go('');
    });
    return () => void sub.then((s) => s.remove());
  }, []);

  useEffect(() => {
    // 新しい Chrome の scrollTo は Promise を返すので、effect の戻り値にしない
    void scrollTo(0, 0);
  }, [page]);

  if (page === 'play') {
    const kind = path[1];
    if (kind === 'daily' || kind === 'try' || GAME_IDS.includes(kind as GameId)) {
      // 同じ画面を続けて開いても、はじめからにする
      return <Play key={path.join('/')} kind={kind as 'daily' | 'try' | GameId} query={query} />;
    }
  }
  if (!save.onboarded) return <Welcome />;
  if (page === 'manual') return <Manual />;
  if (page === 'settings') return <Settings />;
  return <Home />;
}
