import { describe, expect, it } from 'vitest';
import { missingDays, routeStops, stopDates } from './routeMap';
import { scheduleDays } from './tripSchedule';

describe('מפת המסלול', () => {
  it('ההפלגה שלנו: רומא, צ׳יוויטווקיה, ארבעת הנמלים וחזרה', () => {
    const stops = routeStops(scheduleDays, { main: true });
    expect(stops.map((s) => s.num)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(stops.map(stopDates)).toEqual(['12.08–14.08', '15.08', '17.08', '18.08', '19.08', '21.08', '22.08']);
    expect(missingDays(scheduleDays, { main: true })).toBe(0);
  });

  it('ימים רצופים באותו מקום הם עצירה אחת עם טווח תאריכים', () => {
    const days = [
      { id: 'a', date: '2028-04-10', place: 'צפת', lat: 32.96, lon: 35.5 },
      { id: 'b', date: '2028-04-11', place: 'צפת', lat: 32.96, lon: 35.5 },
      { id: 'c', date: '2028-04-12', place: 'טבריה', lat: 32.79, lon: 35.53 },
      { id: 'd', date: '2028-04-13', place: 'בית', lat: null, lon: null },
    ];
    const stops = routeStops(days);
    expect(stops).toHaveLength(2);
    expect(stopDates(stops[0])).toBe('10.04–11.04');
    expect(stopDates(stops[1])).toBe('12.04');
    expect(missingDays(days)).toBe(1);
  });

  it('ימים בים לא נספרים כחסרים', () => {
    expect(missingDays([{ id: 's', date: '2027-08-16', sea: true }])).toBe(0);
  });
});
