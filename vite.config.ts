import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

/** ビルド成果物の一覧を埋め込んだ Service Worker を出力する(オフライン対応) */
function serviceWorker(): Plugin {
  return {
    name: 'zuretore-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const publicFiles = readdirSync('public', { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => `${f.parentPath}/${f.name}`.replace(/^public\//, ''));
      const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...publicFiles].sort();
      const hash = createHash('sha256');
      for (const f of publicFiles) hash.update(readFileSync(`public/${f}`));
      for (const f of Object.values(bundle)) hash.update(f.type === 'chunk' ? f.code : f.source);
      const id = `zuretore-${version}-${hash.digest('hex').slice(0, 10)}`;
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__CACHE_ID__', JSON.stringify(id))
        .replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // GitHub Pages のサブパスでも、アプリ内 WebView でも動くように相対パスにする
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), serviceWorker()],
  build: { target: ['es2022', 'safari16', 'chrome107'] },
});
