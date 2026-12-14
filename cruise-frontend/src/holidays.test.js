import { describe, expect, it } from 'vitest';
import {
  cachedTripHolidays, countryName, holidayGroups, holidayLabel, holidaysByDay, holidaysUrl, loadTripHolidays, parseHolidays,
} from './holidays';
import { tripDays } from './tripDays';

// כמו שמגיע מ-Nager.Date
const IT_2027 = [
  { date: '2027-08-15', localName: 'Ferragosto', name: 'Assumption Day', countryCode: 'IT', global: true, types: ['Public'] },
  { date: '2027-04-25', localName: 'Festa della Liberazione', name: 'Liberation Day', countryCode: 'IT', global: true, types: ['Public'] },
  { date: '2027-08-14', localName: 'Festa locale', name: 'Local feast', countryCode: 'IT', global: false, counties: ['IT-RM'], types: ['Public'] },
  { date: '2027-08-13', localName: 'Giornata', name: 'Observance', countryCode: 'IT', global: true, types: ['Observance'] },
];
const GR_2027 = [
  { date: '2027-08-15', localName: 'Κοίμηση της Θεοτόκου', name: 'Assumption Day', countryCode: 'GR', global: true, types: ['Public'] },
];

const memoryStore = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

const fakeFetch = (byUrl, calls = []) => async (url) => {
  calls.push(url);
  const r = byUrl[url];
  if (r instanceof Error) throw r;
  if (typeof r === 'number') return { ok: r < 400 && r !== 204 ? true : r === 204, status: r, json: async () => [] };
  return { ok: true, status: 200, json: async () => r ?? [] };
};

const days = [
  { id: 'a', date: '2027-08-15', country: 'it', place: 'רומא' },
  { id: 'b', date: '2027-08-16', sea: true, place: 'יום בים' },
  { id: 'c', date: '2027-08-17', country: 'gr', place: 'סנטוריני' },
];

describe('חגים מקומיים', () => {
  it('כתובת לפי שנה ומדינה', () => {
    expect(holidaysUrl('2027', 'it')).toBe('https://date.nager.at/api/v3/PublicHolidays/2027/IT');
  });

  it('רק חגים ציבוריים בכל המדינה', () => {
    expect(parseHolidays(IT_2027).map((h) => h.date)).toEqual(['2027-08-15', '2027-04-25']);
    expect(parseHolidays(null)).toEqual([]);
  });

  it('שם בעברית עם השם המקומי, ובלי תרגום רק השם המקומי', () => {
    expect(holidayLabel({ name: 'Assumption Day', local: 'Ferragosto' })).toBe('חג עליית מריה (Ferragosto)');
    expect(holidayLabel({ name: 'Liberation Day', local: 'Festa della Liberazione' })).toBe('Festa della Liberazione');
    expect(countryName('it')).toBe('איטליה');
  });

  it('בהפלגה שלנו: איטליה, יוון וטורקיה ב-2027, בלי ימים בים', () => {
    expect(holidayGroups(tripDays).map((g) => `${g.country}:${g.year}`).sort()).toEqual(['gr:2027', 'it:2027', 'tr:2027']);
  });

  it('חג מופיע רק ביום שבו נהיה באותה מדינה', () => {
    const map = holidaysByDay(days, { 'it:2027': parseHolidays(IT_2027), 'gr:2027': parseHolidays(GR_2027) });
    expect(Object.keys(map)).toEqual(['2027-08-15']);
    expect(map['2027-08-15']).toEqual([{ date: '2027-08-15', name: 'Assumption Day', local: 'Ferragosto', country: 'it' }]);
  });

  it('15 באוגוסט 2027, יום העלייה לספינה, הוא חג באיטליה', () => {
    const map = holidaysByDay(tripDays, { 'it:2027': parseHolidays(IT_2027) });
    const embark = tripDays.find((d) => d.date === '2027-08-15');
    expect(embark.country).toBe('it');
    expect(map['2027-08-15'][0].local).toBe('Ferragosto');
  });

  it('נטען פעם אחת ונשמר במכשיר לחודש', async () => {
    const store = memoryStore();
    const calls = [];
    const fetchImpl = fakeFetch({ [holidaysUrl('2027', 'it')]: IT_2027, [holidaysUrl('2027', 'gr')]: GR_2027 }, calls);
    const now = Date.parse('2027-07-01T00:00:00Z');
    const map = await loadTripHolidays(days, { fetchImpl, store, now });
    expect(Object.keys(map)).toEqual(['2027-08-15']);
    expect(calls).toHaveLength(2);

    await loadTripHolidays(days, { fetchImpl, store, now: now + 24 * 60 * 60 * 1000 });
    expect(calls).toHaveLength(2);
    expect(cachedTripHolidays(days, store)['2027-08-15'][0].local).toBe('Ferragosto');
  });

  it('בלי אינטרנט: מה ששמור, ואם אין כלום שמור - שגיאה', async () => {
    const store = memoryStore();
    const old = Date.parse('2027-01-01T00:00:00Z');
    await loadTripHolidays(days, { fetchImpl: fakeFetch({ [holidaysUrl('2027', 'it')]: IT_2027 }), store, now: old });
    const offline = async () => {
      throw new Error('offline');
    };
    const later = Date.parse('2027-08-15T08:00:00Z');
    const map = await loadTripHolidays(days, { fetchImpl: offline, store, now: later });
    expect(map['2027-08-15'][0].local).toBe('Ferragosto');
    await expect(loadTripHolidays(days, { fetchImpl: offline, store: memoryStore(), now: later })).rejects.toThrow();
  });

  it('מדינה שאין עליה נתונים (404) לא מפילה את השאר', async () => {
    const fetchImpl = fakeFetch({ [holidaysUrl('2027', 'it')]: IT_2027, [holidaysUrl('2027', 'gr')]: 404 });
    const map = await loadTripHolidays(days, { fetchImpl, store: memoryStore(), now: 0 });
    expect(Object.keys(map)).toEqual(['2027-08-15']);
  });

  it('טיול בלי מדינות: אין מה לטעון', async () => {
    const calls = [];
    const map = await loadTripHolidays([{ id: 'x', date: '2027-01-01', place: 'צפת' }], { fetchImpl: fakeFetch({}, calls), store: memoryStore() });
    expect(map).toEqual({});
    expect(calls).toHaveLength(0);
  });
});
