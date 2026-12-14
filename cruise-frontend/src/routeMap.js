// מפת המסלול לכל טיול: המקומות לפי סדר הימים, עצירה אחת לכל מקום רצוף.
// המקום של כל יום מ-pointOf (tripNumbers.js): הנמל מהמדריך, העיר שנבחרה לתחזית, ובהפלגה שלנו נמל הבית.
// בלי React ובלי Leaflet, כדי שאפשר יהיה לבדוק (routeMap.test.js)
import { pointOf } from './tripNumbers';
import { shortDate } from './tripSchedule';

const same = (a, b) => a && b && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;

// [{ num, lat, lon, place, emoji, dates: ['12.08', ...] }]. ימים בים וימים בלי מקום לא נכנסים
export const routeStops = (days, opts = {}) => {
  const stops = [];
  days.forEach((d) => {
    if (d.sea) return;
    const p = pointOf(d, opts);
    if (!p) return;
    const last = stops.at(-1);
    if (last && same(last, p)) {
      last.dates.push(shortDate(d.date));
      return;
    }
    stops.push({ num: stops.length + 1, lat: p.lat, lon: p.lon, place: d.place || '', emoji: d.emoji || '', dates: [shortDate(d.date)] });
  });
  return stops;
};

// "12.08" או "12.08–14.08"
export const stopDates = (stop) => (stop.dates.length > 1 ? `${stop.dates[0]}–${stop.dates.at(-1)}` : stop.dates[0]);

// כמה ימים בלי מקום במפה (לא בים), כדי להגיד למנהל שאפשר להשלים בדף "טיולים"
export const missingDays = (days, opts = {}) => days.filter((d) => !d.sea && !pointOf(d, opts)).length;
