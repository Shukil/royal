import { describe, expect, it } from 'vitest';
import bundled from '../../utils/tripSchedule.json';
import { TZ_OPTIONS, dayCount, dayRole, formProblem, fromTrip, newForm, toPayload, withRange } from './tripEditor';

// המסך של יצירה ועריכה של טיול (AdminTrips.jsx)
const cruise = { ...bundled, id: 'abc', primary: true, updatedAt: '2026-12-13T08:00:00.000Z' };

describe('טופס הטיול', () => {
  it('ההפלגה עוברת דרך הטופס ונשלחת עם אותם ימים, תאריכים ושעות', () => {
    const payload = toPayload(fromTrip(cruise));
    expect(payload.version).toBe(cruise.updatedAt);
    expect(payload.days.map((d) => d.id)).toEqual(bundled.days.map((d) => d.id));
    for (const [i, d] of payload.days.entries()) {
      const src = bundled.days[i];
      expect(d.date).toBe(src.date);
      expect(d.tz).toBe(src.tz);
      expect(Boolean(d.embark)).toBe(Boolean(src.embark));
      expect(Boolean(d.sea)).toBe(Boolean(src.sea));
      for (const key of ['arrive', 'depart', 'boardBy']) expect(d[key] || undefined).toBe(src[key]);
      for (const key of ['place', 'emoji', 'kicker', 'note']) expect(d[key] || undefined).toBe(src[key]);
    }
  });

  it('בהפלגה: שעות רק ביום העלייה ובימי הנמל', () => {
    const form = fromTrip(cruise);
    const roles = form.days.map((_, i) => dayRole(form, i));
    expect(roles).toEqual(['before', 'before', 'before', 'embark', 'sea', 'port', 'port', 'port', 'sea', 'port', 'port']);
    expect(dayRole({ ...form, kind: 'flight' }, 3)).toBe('day');
  });

  it('טווח תאריכים יוצר ימים, ושינוי שלו שומר את מה שכבר נכתב', () => {
    let form = withRange({ ...newForm(), name: 'טיול', tz: '+02:00' }, '2028-04-10', '2028-04-12');
    expect(form.days.map((d) => d.date)).toEqual(['2028-04-10', '2028-04-11', '2028-04-12']);
    expect(form.days.every((d) => d.tz === '+02:00' && d.id === null)).toBe(true);
    form = { ...form, days: form.days.map((d, i) => (i === 0 ? { ...d, place: 'צפת' } : d)) };
    form = withRange(form, '2028-04-11', '2028-04-14');
    expect(form.days.map((d) => d.date)).toEqual(['2028-04-11', '2028-04-12', '2028-04-13', '2028-04-14']);
    expect(form.days[0].place).toBe('צפת');
    form = withRange(form, '2028-04-11', '2028-04-11');
    expect(form.days).toHaveLength(1);
    // טווח לא תקין לא מוחק ימים
    expect(withRange(form, '2028-04-11', '2028-04-01').days).toHaveLength(1);
  });

  it('טיול חדש נשלח בלי id ובלי version, ובלי שעות כשהוא לא הפלגה', () => {
    let form = withRange({ ...newForm(), name: 'טיסה ללונדון', kind: 'flight' }, '2028-01-01', '2028-01-02');
    form = { ...form, days: form.days.map((d) => ({ ...d, arrive: '10:00', type: 'embark' })) };
    const payload = toPayload(form);
    expect(payload.version).toBeUndefined();
    expect(payload.ship).toBe('');
    expect(payload.days[0]).toEqual({ date: '2028-01-01', tz: '+03:00', place: '', emoji: '', kicker: '', note: '', lat: null, lon: null, weatherPlace: '', country: '' });
  });

  it('בדיקות לפני שליחה', () => {
    const base = withRange({ ...newForm(), name: 'טיול' }, '2028-01-01', '2028-01-03');
    expect(formProblem(base)).toBe(null);
    expect(formProblem({ ...base, name: ' ' })).toBe('יש לכתוב שם לטיול');
    expect(formProblem({ ...base, kind: 'cruise' })).toContain('יום העלייה');
    expect(formProblem({ ...base, start: '', end: '' })).toContain('תאריך');
    expect(dayCount('2028-01-01', '2028-03-31')).toBe(91);
    expect(formProblem({ ...base, end: '2028-03-31' })).toContain('60');
  });

  it('רשימת אזורי הזמן מסודרת, וכוללת את ישראל בקיץ ובחורף', () => {
    const values = TZ_OPTIONS.map((o) => o.value);
    expect(values[0]).toBe('-12:00');
    expect(values.at(-1)).toBe('+14:00');
    expect(values.indexOf('+02:00')).toBeLessThan(values.indexOf('+03:00'));
    expect(values.indexOf('-01:00')).toBeLessThan(values.indexOf('+00:00'));
    expect(TZ_OPTIONS.find((o) => o.value === '+03:00').label).toContain('ישראל בקיץ');
  });

  it('מספרי חירום: נשמרים בטופס, ושורה ריקה לא נשלחת', () => {
    const form = fromTrip({ ...cruise, emergency: { lines: [{ label: 'המדריך', number: '050-1234567', whatsapp: true }], note: 'הערה' } });
    expect(form.emergencyLines.map((l) => l.number)).toEqual(['050-1234567']);
    const payload = toPayload({ ...form, emergencyLines: [...form.emergencyLines, { key: 'x', label: ' ', number: '', whatsapp: false }] });
    expect(payload.emergency).toEqual({ lines: [{ label: 'המדריך', number: '050-1234567', whatsapp: true }], note: 'הערה' });
    expect(toPayload(newForm()).emergency).toEqual({ lines: [], note: '' });
  });

  it('המקום לתחזית עובר מהטיול לטופס ובחזרה', () => {
    const form = fromTrip({ ...cruise, days: cruise.days.map((d, i) => (i ? d : { ...d, lat: 41.9, lon: 12.5, weatherPlace: 'רומא, איטליה' })) });
    expect(form.days[0]).toMatchObject({ lat: 41.9, lon: 12.5, weatherPlace: 'רומא, איטליה' });
    expect(form.days[1]).toMatchObject({ lat: null, lon: null, weatherPlace: '' });
    const payload = toPayload(form);
    expect(payload.days[0]).toMatchObject({ lat: 41.9, lon: 12.5, weatherPlace: 'רומא, איטליה' });
    expect(payload.days[1]).toMatchObject({ lat: null, lon: null });
  });
});
