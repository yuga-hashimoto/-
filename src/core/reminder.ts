import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { addDays, dateKey } from './daily';
import { isDone } from './records';
import { getSave, type Save } from './store';

export const canRemind = Capacitor.isNativePlatform();

/** 開かない日がこれだけ続いたら、自然に止まる */
const DAYS = 14;
const CHANNEL = 'daily';

/** これから知らせる時刻。もう刷り終えた日と、過ぎた時刻は入れない */
export function reminderTimes(save: Save, now: Date): Date[] {
  if (!save.settings.reminder) return [];
  const [h, min] = save.settings.reminder.split(':').map(Number);
  return Array.from({ length: DAYS }, (_, i) => addDays(dateKey(now), i))
    .filter((key) => !isDone(save.daily[key]))
    .map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(y, m - 1, d, h, min);
    })
    .filter((at) => at > now);
}

/** 許可をたずねる。断られたら false */
export async function askReminder(): Promise<boolean> {
  try {
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

let queue: Promise<void> = Promise.resolve();

/** 予約をいまの設定と記録に合わせて置きなおす */
export function syncReminder(): Promise<void> {
  if (!canRemind) return queue;
  queue = queue.then(replace).catch(() => {});
  return queue;
}

async function replace(): Promise<void> {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
  const times = reminderTimes(getSave(), new Date());
  if (!times.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return;
  if (Capacitor.getPlatform() === 'android') {
    await LocalNotifications.createChannel({ id: CHANNEL, name: 'きょうの5問のお知らせ', importance: 3 });
  }
  await LocalNotifications.schedule({
    notifications: times.map((at, i) => ({
      id: i + 1,
      title: 'きょうの絵が届いています',
      body: '5問こたえると刷り上がります。約3分です。',
      channelId: CHANNEL,
      // 1時間ほど遅れることはあるが、日課の知らせのために正確なアラームの権限までは求めない
      isExactNotification: false,
      schedule: { at, allowWhileIdle: true },
    })),
  });
}
