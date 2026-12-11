import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { allAboardEvents, at, clockAt, findTripDay, tripDays, tzMinutes } from './tripDays';

// התאריכים בשרת (utils/trip.js) צריכים להתאים לאלה של האתר
const require = createRequire(import.meta.url);
const { PLAN_DAYS, PORT_DAYS, TRIP_RANGE } = require('../../utils/trip.js');

const HOUR = 60 * 60 * 1000;
const day = (date) => tripDays.find((d) => d.date === date);

describe('נתוני ימי הטיול', () => {
  it('ימים רצופים, יום אחרי יום', () => {
    for (let i = 1; i < tripDays.length; i++) {
      expect(Date.parse(tripDays[i].date) - Date.parse(tripDays[i - 1].date)).toBe(24 * HOUR);
    }
  });

  it('היום בשבוע מתאים לתאריך', () => {
    for (const d of tripDays) {
      const weekday = new Date(`${d.date}T12:00:00Z`).toLocaleDateString('he-IL', { weekday: 'long', timeZone: 'UTC' });
      expect(weekday.replace(/^יום /, ''), d.date).toBe(d.weekday);
    }
  });

  it('בכל יום נמל: מגיעים, חוזרים לספינה ומפליגים בסדר הנכון', () => {
    const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    for (const d of tripDays.filter((x) => x.boardBy)) {
      expect(toMin(d.boardBy), d.date).toBeLessThan(toMin(d.depart));
      if (d.arrive) expect(toMin(d.arrive), d.date).toBeLessThan(toMin(d.boardBy));
    }
  });

  it('ימי הנמל והימים לתוכנית זהים לאלה שבשרת', () => {
    expect(tripDays.filter((d) => d.boardBy).map((d) => d.date)).toEqual(PORT_DAYS);
    expect(tripDays.filter((d) => !d.sea).map((d) => d.date)).toEqual(PLAN_DAYS);
  });

  it('כל ימי הטיול בטווח התאריכים שהשרת מקבל', () => {
    for (const d of tripDays) {
      expect(d.date >= TRIP_RANGE.min && d.date <= TRIP_RANGE.max, d.date).toBe(true);
    }
  });
});

describe('אזורי זמן', () => {
  it('tzMinutes', () => {
    expect(tzMinutes('+03:00')).toBe(180);
    expect(tzMinutes('+02:00')).toBe(120);
    expect(tzMinutes('-04:30')).toBe(-270);
  });

  it('at: שעה מקומית ביום בטיול לזמן מוחלט', () => {
    expect(at({ date: '2027-08-17', tz: '+03:00' }, '22:30')).toBe(Date.parse('2027-08-17T19:30:00Z'));
    expect(at({ date: '2027-08-15', tz: '+02:00' }, '00:00')).toBe(Date.parse('2027-08-14T22:00:00Z'));
  });

  it('clockAt: השעה עכשיו באזור הזמן של היום, גם במעבר יום', () => {
    const now = Date.parse('2027-08-17T22:05:00Z');
    expect(clockAt(now, '+03:00')).toBe('01:05');
    expect(clockAt(now, '+02:00')).toBe('00:05');
    expect(clockAt(Date.parse('2027-08-17T06:00:00Z'), '+03:00')).toBe('09:00');
  });
});

describe('findTripDay', () => {
  it('לפני הטיול ואחריו אין יום', () => {
    expect(findTripDay(at(day('2027-08-12'), '00:00') - 1)).toBeNull();
    expect(findTripDay(at(day('2027-08-22'), '00:00') + 24 * HOUR)).toBeNull();
  });

  it('מחצות עד חצות בשעון המקומי של אותו יום', () => {
    const santorini = day('2027-08-17');
    expect(findTripDay(at(santorini, '00:00')).day).toBe(santorini);
    expect(findTripDay(at(santorini, '23:59')).day).toBe(santorini);
    expect(findTripDay(at(santorini, '00:00') - 1).day.date).toBe('2027-08-16');
  });

  it('מחזיר גם את היום הבא, ובסוף הטיול אין יום הבא', () => {
    expect(findTripDay(at(day('2027-08-17'), '12:00')).next.date).toBe('2027-08-18');
    expect(findTripDay(at(day('2027-08-22'), '12:00')).next).toBeNull();
  });

  it('כשהשעון זז שעה קדימה (15.08 ב-‎+02 ל-16.08 ב-‎+03), השעה החופפת נשארת ביום הקודם', () => {
    const start16 = at(day('2027-08-16'), '00:00');
    expect(start16).toBeLessThan(at(day('2027-08-15'), '00:00') + 24 * HOUR);
    expect(findTripDay(start16).day.date).toBe('2027-08-15');
    expect(findTripDay(at(day('2027-08-15'), '00:00') + 24 * HOUR).day.date).toBe('2027-08-16');
  });

  it('כשהשעון זז שעה אחורה (19.08 ב-‎+03 ל-20.08 ב-‎+02), השעה שבאמצע שייכת ל-19.08', () => {
    const end19 = at(day('2027-08-19'), '00:00') + 24 * HOUR;
    const start20 = at(day('2027-08-20'), '00:00');
    expect(start20 - end19).toBe(HOUR);
    expect(findTripDay(end19).day.date).toBe('2027-08-19');
    expect(findTripDay(start20 - 1).day.date).toBe('2027-08-19');
    expect(findTripDay(start20).day.date).toBe('2027-08-20');
  });
});

describe('allAboardEvents', () => {
  it('אירוע ליומן לכל יום עם שעת חזרה לספינה, עם התראות שעתיים ושעה לפני', () => {
    expect(allAboardEvents.map((e) => e.date)).toEqual(PORT_DAYS);
    for (const e of allAboardEvents) {
      const d = day(e.date);
      expect(e.time).toBe(d.boardBy);
      expect(e.endTime).toBe(d.depart);
      expect(e.alarms).toEqual([120, 60]);
      expect(e.description).toContain(`מפליגה ב-${d.depart}`);
    }
    expect(new Set(allAboardEvents.map((e) => e.id)).size).toBe(allAboardEvents.length);
  });

  it('ביום העלייה כתוב "עולים", ובנמלים "חוזרים"', () => {
    expect(allAboardEvents.find((e) => e.date === '2027-08-15').title).toContain('עולים לספינה עד 13:30');
    expect(allAboardEvents.find((e) => e.date === '2027-08-17').title).toContain('חוזרים לספינה עד 22:30');
  });
});
