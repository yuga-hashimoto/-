# ズレトレ

**感覚の「ズレ」と「自信」で遊ぶ脳トレ。** Android・iPhone・ブラウザで動きます。

時間、音、色、重さ、数。10種のゲームに感じたまま答えて、「正解はこの中にあるはず」という**自信の輪**を置きます。正解が重なりにくると、自分の感覚がどちらへどれくらいズレているかがわかります。

毎日の5問に答えると、1問ごとに版が刷られ、5問で1枚の絵になります。答えがズレたぶんだけ版もずれるので、同じ日の絵でも仕上がりは人それぞれです。

- [ダウンロード(最新版)](../../releases/latest)
- [企画書: 競合分析とコンセプト](docs/CONCEPT.md)

広告・ログイン・データ送信はありません。記録は端末の中だけに保存されます。

## 開発

Node.js 24 以上が必要です。

```bash
npm ci
npm run dev      # http://localhost:5173
npm test         # ロジックのテスト
npm run build && npm run e2e   # ブラウザでの通しプレイ
```

`#/play/<ゲーム>?level=7&seed=3` を開くと、レベルと問題を指定して試せます(例: `#/play/path?level=7&seed=3`)。

### アプリ版

```bash
npm run sync           # ビルドして android/ と ios/ に反映
cd android && ./gradlew assembleRelease
open ios/App/App.xcodeproj    # macOS と Xcode が必要
```

### つくり

| 場所 | 中身 |
|---|---|
| `src/games/` | ゲーム1種につき1ファイル。出題(`make〜`)と判定(`judge〜`)は画面から独立した関数 |
| `src/core/` | 採点、日替わり、統計、保存、音、振動、お知らせ |
| `src/draw/` | 版ズレの描画、図形の計算、きょうの絵(`subjects.ts` が下絵、`prints.ts` が刷り) |
| `src/app/` | 画面 |

ゲームを足すときは、`src/games/types.ts` の `GameDef` を実装して `ids.ts` と `index.ts` に登録します。

## リリース

`package.json` の `version` を上げ、`docs/releases/<版>.md` を書いて `main` に入れます。そのあと、どちらかで公開します。

- GitHub の画面: **Actions → リリース → Run workflow**(ブランチは `main`)
- 手元のターミナル: `git tag v1.0.1 && git push origin v1.0.1`

GitHub Actions がテスト → ビルド → エミュレーターでの起動確認を行い、すべて通ると Release に APK・AAB・IPA・ブラウザ版を公開します。

### ブラウザ版の公開

リポジトリの Settings → Pages → Source を **GitHub Actions** にすると、`main` への反映のたびに公開されます。

### ストアに出すとき

- **Google Play**: 自分の鍵を作り、リポジトリの Secrets に `ANDROID_KEYSTORE_BASE64`・`ANDROID_KEYSTORE_PASSWORD`・`ANDROID_KEY_ALIAS`・`ANDROID_KEY_PASSWORD` を登録します。登録がない間は、リポジトリに入っている直接インストール用の鍵(`android/app/sideload.keystore`)で署名します。この鍵は公開されているので、ストアには使えません。鍵を切り替えると上書き更新はできず、入れ直しになります。
- **App Store**: Apple Developer Program への登録と、証明書での署名が必要です。CI が作る IPA は未署名です。

## ライセンス

コードは [MIT](LICENSE)。フォントの Dela Gothic One と BIZ UDPGothic は [SIL Open Font License 1.1](public/licenses/OFL.txt) です。
