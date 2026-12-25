import { useEffect, useState } from 'react';
import { dateKey } from '../core/daily';

/** きょうの日付。開いたまま日付が変わったり、翌朝に戻ってきたりしても追いつく */
export function useToday(): string {
  const [key, setKey] = useState(() => dateKey(new Date()));
  useEffect(() => {
    const check = () => setKey(dateKey(new Date()));
    const id = setInterval(check, 20_000);
    document.addEventListener('visibilitychange', check);
    addEventListener('focus', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      removeEventListener('focus', check);
    };
  }, []);
  return key;
}
