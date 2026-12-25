import { useSyncExternalStore } from 'react';

const read = () => location.hash.replace(/^#\/?/, '');

export function useRoute(): { path: string[]; query: URLSearchParams } {
  const hash = useSyncExternalStore((l) => {
    addEventListener('hashchange', l);
    return () => removeEventListener('hashchange', l);
  }, read);
  const [path, query] = hash.split('?');
  return { path: path.split('/').filter(Boolean), query: new URLSearchParams(query) };
}

export function go(path: string, replace = false): void {
  if (replace) location.replace(`#/${path}`);
  else location.hash = `#/${path}`;
}
