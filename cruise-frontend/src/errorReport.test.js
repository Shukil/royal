import { describe, expect, it } from 'vitest';
import {
  DAILY_LIMIT, MAX_PENDING, REPEAT_GAP, addPending, buildReport, cleanPage, cleanText, deviceOf, flushPending,
  sendReport, takeSlot,
} from './errorReport';

const memoryStorage = () => {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    dump: (k) => JSON.parse(data.get(k) ?? 'null'),
  };
};

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';

describe('cleanText', () => {
  it('שורה אחת בלי מייל, טלפון ופרמטרים', () => {
    expect(cleanText('  a\n b  dana@test.com https://x.example/a?token=1 050-123-4567 ')).toBe('a b … https://x.example/a …');
  });
  it('קוצר לאורך המרבי', () => {
    expect(cleanText('א'.repeat(400))).toHaveLength(300);
  });
});

describe('cleanPage', () => {
  it('רק הנתיב, ומזהים מוחלפים', () => {
    expect(cleanPage('/schedule/65a1b2c3d4e5f60718293a4b')).toBe('/schedule/:id');
    expect(cleanPage('/reset-password?token=abc')).toBe('/reset-password');
    expect(cleanPage('/guide/rome')).toBe('/guide/rome');
  });
});

describe('deviceOf', () => {
  it('רק מערכת ודפדפן', () => {
    expect(deviceOf(IPHONE)).toBe('iPhone · Safari');
    expect(deviceOf(ANDROID)).toBe('Android · Chrome');
    expect(deviceOf('')).toBe('אחר · אחר');
  });
});

describe('buildReport', () => {
  it('בונה דיווח בלי פרטים אישיים', () => {
    const r = buildReport({ kind: 'screen', error: new TypeError('x is undefined'), pathname: '/plan?day=2', userAgent: IPHONE, online: false });
    expect(r).toEqual({ kind: 'screen', message: 'TypeError: x is undefined', page: '/plan', version: 'dev', device: 'iPhone · Safari', offline: true });
  });
  it('דף שלא נטען מסומן chunk', () => {
    const r = buildReport({ kind: 'screen', error: new TypeError('Failed to fetch dynamically imported module: /assets/Plan.js'), pathname: '/plan' });
    expect(r.kind).toBe('chunk');
  });
  it('הודעות בלי תוכן או של תוספים לא נשלחות', () => {
    expect(buildReport({ kind: 'script', error: { message: 'Script error.' }, pathname: '/' })).toBeNull();
    expect(buildReport({ kind: 'script', error: new Error('ResizeObserver loop completed'), pathname: '/' })).toBeNull();
    expect(buildReport({ kind: 'script', error: null, pathname: '/' })).toBeNull();
  });
});

describe('takeSlot', () => {
  const report = { kind: 'screen', message: 'boom at 12' };
  it('אותה תקלה לא נשלחת שוב בתוך כמה שעות, גם אם המספרים שונים', () => {
    const s = memoryStorage();
    expect(takeSlot(report, s, 1000)).toBe(true);
    expect(takeSlot({ ...report, message: 'boom at 13' }, s, 2000)).toBe(false);
    expect(takeSlot(report, s, 1000 + REPEAT_GAP)).toBe(true);
  });
  it('לא יותר מהמגבלה היומית', () => {
    const s = memoryStorage();
    for (let i = 0; i < DAILY_LIMIT; i += 1) expect(takeSlot({ kind: 'script', message: `err ${'a'.repeat(i + 1)}` }, s, 5000)).toBe(true);
    expect(takeSlot({ kind: 'script', message: 'another' }, s, 5000)).toBe(false);
  });
  it('אחסון פגום לא שובר', () => {
    const s = memoryStorage();
    s.setItem('error-reports-sent', '{not json');
    expect(takeSlot(report, s, 1000)).toBe(true);
  });
});

describe('sendReport / flushPending', () => {
  const report = { kind: 'script', message: 'boom' };
  it('בלי חיבור הדיווח נשמר ונשלח אחר כך', async () => {
    const s = memoryStorage();
    const offline = () => Promise.reject(new TypeError('Failed to fetch'));
    expect(await sendReport(report, { storage: s, fetchImpl: offline })).toBe(false);
    expect(s.dump('error-reports-pending')).toEqual([report]);

    const calls = [];
    const online = (url, init) => {
      calls.push([url, JSON.parse(init.body)]);
      return Promise.resolve({ status: 204 });
    };
    expect(await flushPending({ storage: s, fetchImpl: online })).toBe(1);
    expect(calls[0][0]).toMatch(/\/client-errors$/);
    expect(calls[0][1]).toEqual(report);
    expect(s.dump('error-reports-pending')).toEqual([]);
  });
  it('שגיאת שרת נשמרת לניסיון נוסף, דחייה (4xx) לא', async () => {
    const s = memoryStorage();
    await sendReport(report, { storage: s, fetchImpl: () => Promise.resolve({ status: 503 }) });
    expect(s.dump('error-reports-pending')).toHaveLength(1);
    const s2 = memoryStorage();
    await sendReport(report, { storage: s2, fetchImpl: () => Promise.resolve({ status: 429 }) });
    expect(s2.dump('error-reports-pending')).toBeNull();
  });
  it('שומר רק את האחרונים', () => {
    const s = memoryStorage();
    for (let i = 0; i < MAX_PENDING + 5; i += 1) addPending({ kind: 'script', message: `e${i}` }, s);
    const pending = s.dump('error-reports-pending');
    expect(pending).toHaveLength(MAX_PENDING);
    expect(pending.at(-1).message).toBe(`e${MAX_PENDING + 4}`);
  });
});
