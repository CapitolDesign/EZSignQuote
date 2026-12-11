// Persistence helpers for folder handle & highest issued estimate number
export const START_ESTIMATE_NUM = 11300;
const HIGH_KEY = 'ezquote_highest_issued_estimate';

export function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('ezquote_store', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T = any>(key: string): Promise<T | undefined> {
  try {
    const db = await idbOpen();
    return await new Promise((resolve, reject) => {
      const r = db.transaction('kv').objectStore('kv').get(key);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } catch (e) {
    return undefined;
  }
}

export async function idbSet(key: string, val: any): Promise<void> {
  try {
    const db = await idbOpen();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('IndexedDB unavailable', e);
  }
}

export function getStoredHighest(): number {
  let v = 0;
  try {
    v = parseInt(localStorage.getItem(HIGH_KEY) || '', 10) || 0;
  } catch {}
  return v;
}

export async function getStoredHighestAsync(): Promise<number> {
  const rawVal = await idbGet<string | number>(HIGH_KEY);
  const idbVal = rawVal != null ? parseInt(String(rawVal), 10) || 0 : 0;
  return Math.max(getStoredHighest(), idbVal);
}

export async function recordIssuedNumber(n: number | string): Promise<void> {
  const num = typeof n === 'number' ? n : parseInt(n, 10);
  if (isNaN(num)) return;
  const cur = await getStoredHighestAsync();
  if (num > cur) {
    try {
      localStorage.setItem(HIGH_KEY, String(num));
    } catch {}
    await idbSet(HIGH_KEY, num);
  }
}

export function sanitizeFilename(str: string): string {
  return (str || 'Unspecified').replace(/[/\\?%*:|"<>]/g, '').trim();
}
