import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.yugahashimoto.zuretore',
  appName: 'ズレトレ',
  webDir: 'dist',
  backgroundColor: '#EDF0EA',
  ios: { contentInset: 'never' },
  // 画面の端の余白は CSS 変数で受け取り、夜の画面を端まで塗れるようにする
  plugins: {
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    LocalNotifications: { smallIcon: 'ic_stat_zure', iconColor: '#0A7BD0' },
  },
};

export default config;
