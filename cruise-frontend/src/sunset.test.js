import { describe, expect, it } from 'vitest';
import { sunsetAt, sunsetForDay } from './sunset';
import { tripDays } from './tripDays';

const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const day = (id) => tripDays.find((d) => d.id === id);

describe('שקיעה', () => {
  it('matches published sunset times within a few minutes', () => {
    // תל אביב, 21 ביוני 2027: השקיעה בסביבות 19:49 שעון קיץ (UTC+3)
    const ms = sunsetAt(Date.parse('2027-06-21T12:00:00+03:00'), 32.0853, 34.7818);
    const local = new Date(ms + 3 * 3600000);
    const m = local.getUTCHours() * 60 + local.getUTCMinutes();
    expect(Math.abs(m - (19 * 60 + 49))).toBeLessThanOrEqual(4);
  });

  it('gives every trip day a sunset time in the evening', () => {
    tripDays.forEach((d) => {
      const sun = sunsetForDay(d);
      expect(sun).not.toBeNull();
      expect(minutes(sun.time)).toBeGreaterThan(19 * 60 + 15);
      expect(minutes(sun.time)).toBeLessThan(21 * 60);
    });
  });

  it('says where to watch it: in town when the ship is in port, from the deck otherwise', () => {
    const santorini = sunsetForDay(day('santorini'));
    expect(santorini.approx).toBe(false);
    expect(santorini.tip).toMatch(/אויה/);
    // מיקונוס: הספינה יוצאת ב-17:00, הרבה לפני השקיעה
    const mykonos = sunsetForDay(day('mykonos'));
    expect(mykonos.approx).toBe(true);
    expect(mykonos.tip).toMatch(/סיפון/);
    expect(sunsetForDay(day('sea-1')).tip).toMatch(/סיפון/);
  });
});
