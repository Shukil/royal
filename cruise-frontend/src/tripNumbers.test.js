import { describe, expect, it } from 'vitest';
import { busiestDay, numberRows, pointOf, routeKm, tripNumbers } from './tripNumbers';
import { scheduleDays } from './tripSchedule';

describe('הטיול במספרים', () => {
  const cruise = tripNumbers(scheduleDays, { cruise: true, main: true });

  it('ההפלגה שלנו: 11 ימים, 3 מדינות, 4 נמלים ו-2 ימים בים', () => {
    expect(cruise.days).toBe(11);
    expect(cruise.countries).toEqual(['איטליה', 'יוון', 'טורקיה']);
    expect(cruise.ports).toBe(4);
    expect(cruise.seaDays).toBe(2);
  });

  it('קילומטרים בקו ישר מצ׳יוויטווקיה דרך הנמלים ובחזרה', () => {
    expect(cruise.km).toBeGreaterThan(2500);
    expect(cruise.km).toBeLessThan(3500);
    expect(cruise.km % 10).toBe(0);
  });

  it('נמל הבית רק בהפלגה שלנו, ובטיול אחר העיר שנבחרה לתחזית', () => {
    expect(pointOf({ id: 'embark', embark: true }, { main: true })).not.toBeNull();
    expect(pointOf({ id: 'embark', embark: true })).toBeNull();
    expect(pointOf({ id: 'd1', lat: 32.08, lon: 34.78 })).toEqual({ lat: 32.08, lon: 34.78 });
  });

  it('טיול בארץ: מקומות במקום נמלים, ובלי מקום אחד בלבד אין קילומטרים', () => {
    const days = [
      { id: 'a', date: '2028-04-10', place: 'צפת', country: 'il', lat: 32.96, lon: 35.5 },
      { id: 'b', date: '2028-04-11', place: 'טבריה', country: 'il', lat: 32.79, lon: 35.53 },
    ];
    const n = tripNumbers(days);
    expect(n.ports).toBe(0);
    expect(n.places).toBe(2);
    expect(n.km).toBeGreaterThan(10);
    const rows = numberRows(n).map((r) => r.label);
    expect(rows).toEqual(['ימים', 'מדינה', 'מקומות', 'ק״מ']);
    expect(routeKm([days[0]])).toBe(0);
  });

  it('עם היומן: תמונות, שורות ומשתתפים, והיום עם הכי הרבה תמונות', () => {
    const journal = { photos: 12, notes: 3, people: ['דנה', 'יוסי'] };
    const labels = numberRows(cruise, { cruise: true, journal }).map((r) => r.label);
    expect(labels).toEqual(['ימים', 'מדינות', 'נמלים', 'ימים בים', 'ק״מ', 'תמונות ביומן', 'שורות ביומן', 'משתתפים ביומן']);
    expect(busiestDay([
      { date: '2027-08-17', photos: [1, 2, 3] },
      { date: '2027-08-18', photos: [1] },
      { date: '2027-08-19', photos: [] },
    ])).toEqual({ date: '2027-08-17', photos: 3 });
    expect(busiestDay([])).toBeNull();
  });
});
