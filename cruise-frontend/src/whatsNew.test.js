import { describe, expect, it } from 'vitest';
import { markSeen, readSeen, sinceLabel, whatsNewRows } from './whatsNew';

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
};

describe('מתי סימנו "ראיתי"', () => {
  it('בביקור הראשון אין זמן, ואחרי סימון הוא נשמר', () => {
    const store = memory();
    expect(readSeen(store, 'k')).toBe(null);
    markSeen(new Date('2027-08-12T10:00:00Z'), store, 'k');
    expect(readSeen(store, 'k')).toBe('2027-08-12T10:00:00.000Z');
  });

  it('ערך לא תקין נחשב כמו ביקור ראשון', () => {
    const store = memory();
    store.setItem('k', 'nonsense');
    expect(readSeen(store, 'k')).toBe(null);
  });
});

describe('השורות של הכרטיס', () => {
  it('רק סוגים עם משהו חדש, ביחיד או ברבים', () => {
    const rows = whatsNewRows({
      plan: { count: 1, latest: [{ title: 'סיור', date: '2027-08-15' }] },
      events: { count: 0, latest: [] },
      polls: { count: 2, latest: [{ title: 'איפה אוכלים?' }, { title: 'מתי יוצאים?' }] },
      photos: { count: 3, latest: [{ title: 'שקיעה' }] },
    });
    expect(rows.map((r) => r.text)).toEqual(['פריט חדש בתוכנית', '2 סקרים חדשים', '3 תמונות חדשות ביומן']);
    expect(rows[0]).toMatchObject({ to: '/plan', names: ['סיור'] });
    expect(rows[2].names).toEqual([]);
  });

  it('בלי נתונים אין שורות', () => {
    expect(whatsNewRows(null)).toEqual([]);
  });
});

describe('מאז מתי', () => {
  const now = new Date(2027, 7, 12, 20, 0);
  it('היום, אתמול או תאריך', () => {
    expect(sinceLabel(new Date(2027, 7, 12, 9, 5).toISOString(), now)).toMatch(/^מאז היום ב-/);
    expect(sinceLabel(new Date(2027, 7, 11, 18, 30).toISOString(), now)).toMatch(/^מאז אתמול ב-/);
    expect(sinceLabel(new Date(2027, 7, 8, 9, 0).toISOString(), now)).toMatch(/^מאז 8\.8 ב-/);
  });
});
