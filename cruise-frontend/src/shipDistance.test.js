import { describe, expect, it } from 'vitest';
import { bearing, directionName, distanceKm, formatDistance, pierOf, shipDistance, walkMinutes } from './shipDistance';
import { at } from './tripDays';

// מיקונוס: הנמל החדש בטורלוס, חוזרים עד 16:30 (+03:00)
const mykonos = { id: 'mykonos', date: '2027-08-19', tz: '+03:00', boardBy: '16:30' };
const santorini = { id: 'santorini', date: '2027-08-17', tz: '+03:00', boardBy: '22:30', planMargin: 90 };
// כ-2.3 ק״מ דרומה מהנמל, בערך בחורה (העיר)
const town = { lat: 37.4455, lon: 25.3289 };

describe('shipDistance', () => {
  it('מוצא את הנמל של כל יום נמל, ולא ביום בלי נקודה במפה', () => {
    expect(pierOf(mykonos).name).toMatch(/טורלוס/);
    expect(pierOf({ id: 'sea-1' })).toBeNull();
  });

  it('מחשב מרחק וכיוון בקו ישר', () => {
    const pier = pierOf(mykonos);
    const km = distanceKm(town, pier);
    expect(km).toBeGreaterThan(1.8);
    expect(km).toBeLessThan(2.8);
    expect(directionName(bearing(town, pier))).toBe('צפון');
    expect(formatDistance(0.437)).toBe('440 מ׳');
    expect(formatDistance(2.36)).toBe('2.4 ק״מ');
  });

  it('זמן הליכה כולל תוספת על הדרך', () => {
    expect(walkMinutes(4.5)).toBe(78);
    expect(walkMinutes(0)).toBe(1);
  });

  it('יש זמן, צריך לצאת עכשיו, או שברגל כבר לא מגיעים', () => {
    const back = at(mykonos, '16:30');
    expect(shipDistance({ day: mykonos, position: town, now: back - 3 * 60 * 60000 }).status).toBe('ok');
    expect(shipDistance({ day: mykonos, position: town, now: back - 70 * 60000 }).status).toBe('tight');
    expect(shipDistance({ day: mykonos, position: town, now: back - 20 * 60000 }).status).toBe('late');
  });

  it('ליד הנמל, ובסנטוריני עם מרווח גדול יותר', () => {
    const pier = pierOf(mykonos);
    expect(shipDistance({ day: mykonos, position: { lat: pier.lat + 0.001, lon: pier.lon }, now: at(mykonos, '12:00') }).status).toBe('here');
    const fira = { lat: 36.4166, lon: 25.4315 };
    const res = shipDistance({ day: santorini, position: fira, now: at(santorini, '21:00') });
    expect(res.margin).toBe(90);
    expect(res.status).toBe('tight');
  });

  it('בלי מיקום או בלי שעת חזרה אין תוצאה', () => {
    expect(shipDistance({ day: mykonos, position: null, now: 0 })).toBeNull();
    expect(shipDistance({ day: { id: 'mykonos' }, position: town, now: 0 })).toBeNull();
  });
});
