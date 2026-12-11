import { describe, expect, it, vi } from 'vitest';
import {
  RELOAD_GAP, errorScreenText, isChunkLoadError, reloadOnceForNewVersion, shouldReloadForChunkError,
} from './pageErrors';

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
};

describe('isChunkLoadError', () => {
  it('מזהה את ההודעות של כל הדפדפנים כשקובץ של דף לא נטען', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Plan-abc.js'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/Plan-abc.css'))).toBe(true);
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: '' })).toBe(true);
  });

  it('לא מבלבל תקלות אחרות עם עדכון גרסה', () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
  });
});

describe('shouldReloadForChunkError', () => {
  const now = 1_800_000_000_000;
  it('טוען מחדש בפעם הראשונה כשיש חיבור', () => {
    expect(shouldReloadForChunkError({ online: true, lastReloadAt: null, now })).toBe(true);
  });
  it('לא טוען מחדש בלי חיבור (הטעינה הייתה נכשלת)', () => {
    expect(shouldReloadForChunkError({ online: false, lastReloadAt: null, now })).toBe(false);
  });
  it('לא נכנס ללולאה: פעם אחת בדקה לכל היותר', () => {
    expect(shouldReloadForChunkError({ online: true, lastReloadAt: String(now - 5000), now })).toBe(false);
    expect(shouldReloadForChunkError({ online: true, lastReloadAt: String(now - RELOAD_GAP), now })).toBe(true);
  });
  it('שעון שזז אחורה לא חוסם לתמיד', () => {
    expect(shouldReloadForChunkError({ online: true, lastReloadAt: String(now + 10_000), now })).toBe(true);
  });
});

describe('reloadOnceForNewVersion', () => {
  it('טוען מחדש פעם אחת, ובפעם השנייה משאיר את מסך השגיאה', () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const now = 1_800_000_000_000;
    expect(reloadOnceForNewVersion({ reload, storage, online: true, now })).toBe(true);
    expect(reloadOnceForNewVersion({ reload, storage, online: true, now: now + 1000 })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('בלי חיבור לא טוען מחדש', () => {
    const reload = vi.fn();
    expect(reloadOnceForNewVersion({ reload, storage: memoryStorage(), online: false, now: 1 })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it('אחסון שזורק שגיאה (מצב פרטי) לא מפיל את הדף', () => {
    const storage = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    const reload = vi.fn();
    expect(reloadOnceForNewVersion({ reload, storage, online: true, now: 1 })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('errorScreenText', () => {
  it('מסביר בעברית ונותן כיוון, לפי סוג התקלה', () => {
    expect(errorScreenText({ chunk: false, online: true }).title).toBe('משהו השתבש בדף הזה');
    expect(errorScreenText({ chunk: true, online: true }).title).toBe('האתר התעדכן');
    expect(errorScreenText({ chunk: true, online: false }).body).toMatch(/אין עכשיו חיבור/);
  });
});
