import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App } from './app/App';
import { Crash } from './app/Crash';
import { loadSave } from './core/store';
import './styles.css';

async function boot() {
  // 端末の保存領域が読めなくても、必ず起動はする
  await loadSave().catch(() => {});
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Crash>
        <App />
      </Crash>
    </StrictMode>,
  );
  // canvas の文字は自動では読み込まれないので、先に用意しておく
  void Promise.all([document.fonts.load("40px 'Dela'", 'あ0'), document.fonts.load("16px 'BIZ'", 'あ0'), document.fonts.load("700 16px 'BIZ'", 'あ0')]);
  if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

void boot();
