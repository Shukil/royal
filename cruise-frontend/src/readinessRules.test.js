import { describe, expect, it } from 'vitest';
import { REPORT_EVERY, readinessPayload, shouldReport } from './readinessRules';

const full = { at: 1000, api: { ok: 10, total: 10 }, maps: { ok: 5, total: 5 }, photos: { ok: 3, total: 3 } };
const partial = { at: 2000, api: { ok: 3, total: 10 } };

describe('readinessPayload', () => {
  it('הכנה מלאה', () => {
    expect(readinessPayload({ installed: true, prepared: full })).toEqual({ installed: true, prepAt: 1000, prepResult: 'full' });
  });
  it('הכנה חלקית', () => {
    expect(readinessPayload({ installed: false, prepared: partial })).toEqual({ installed: false, prepAt: 2000, prepResult: 'partial' });
  });
  it('עוד לא הכינו', () => {
    expect(readinessPayload({ installed: undefined, prepared: null })).toEqual({ installed: false, prepAt: null, prepResult: null });
  });
});

describe('shouldReport', () => {
  const payload = { installed: true, prepAt: 1000, prepResult: 'full' };
  const last = { userId: 'u1', payload, at: 10_000 };
  it('בלי חיבור או בלי משתמש לא שולחים', () => {
    expect(shouldReport({ last: null, userId: 'u1', payload, now: 0, online: false })).toBe(false);
    expect(shouldReport({ last: null, userId: null, payload, now: 0, online: true })).toBe(false);
  });
  it('פעם ראשונה, או משתמש אחר באותו מכשיר', () => {
    expect(shouldReport({ last: null, userId: 'u1', payload, now: 0, online: true })).toBe(true);
    expect(shouldReport({ last, userId: 'u2', payload, now: 10_001, online: true })).toBe(true);
  });
  it('בלי שינוי, רק אחרי מספיק זמן', () => {
    expect(shouldReport({ last, userId: 'u1', payload, now: 10_000 + REPORT_EVERY - 1, online: true })).toBe(false);
    expect(shouldReport({ last, userId: 'u1', payload, now: 10_000 + REPORT_EVERY, online: true })).toBe(true);
  });
  it('שינוי (הכנה חדשה, התקנה) נשלח מיד', () => {
    expect(shouldReport({ last, userId: 'u1', payload: { ...payload, prepAt: 5000 }, now: 10_001, online: true })).toBe(true);
    expect(shouldReport({ last, userId: 'u1', payload: { ...payload, installed: false }, now: 10_001, online: true })).toBe(true);
  });
  it('שעון שזז אחורה לא חוסם', () => {
    expect(shouldReport({ last, userId: 'u1', payload, now: 5_000, online: true })).toBe(true);
  });
});
