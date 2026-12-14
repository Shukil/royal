// "הטיול במספרים": ימים, מדינות, נמלים או מקומות, ימים בים וקילומטרים, ומיומן הזיכרונות תמונות, שורות ומשתתפים.
// מחושב בטלפון מהטיול עצמו, בלי שירות חיצוני. בלי React, כדי שאפשר יהיה לבדוק (tripNumbers.test.js)
import { mapPoints } from './mapData';
import { distanceKm } from './shipDistance';
import { countryName } from './holidays';

// נמל הבית של ההפלגה שלנו (צ׳יוויטווקיה), שאין לו נקודה במפה של רומא
const CIVITAVECCHIA = { lat: 42.0935, lon: 11.7875 };
// ימי רומא לפני ההפלגה: מרכז העיר (ליד הפנתאון)
const ROME = { lat: 41.8986, lon: 12.4768 };

// המקום של יום במפה: הנמל מהמדריך, העיר שנבחרה לתחזית, ובהפלגה שלנו רומא בימים שלפני ונמל הבית ביום העלייה והירידה
export const pointOf = (day, { main = false } = {}) => {
  const pier = (mapPoints[day.id] || []).find((p) => p.kind === 'port');
  if (pier) return { lat: pier.lat, lon: pier.lon };
  if (Number.isFinite(day.lat) && Number.isFinite(day.lon)) return { lat: day.lat, lon: day.lon };
  if (main && /^rome-\d/.test(day.id || '')) return ROME;
  if (main && (day.embark || day.disembark || day.id === 'embark' || day.id === 'disembark')) return CIVITAVECCHIA;
  return null;
};

// הדרך בקו ישר בין המקומות לפי סדר הימים (בים הדרך ארוכה יותר). רק בין מקומות שונים
export const routeKm = (days, opts) => {
  const points = days.filter((d) => !d.sea).map((d) => pointOf(d, opts)).filter(Boolean);
  let km = 0;
  for (let i = 1; i < points.length; i++) km += distanceKm(points[i - 1], points[i]);
  return points.length >= 2 ? Math.round(km / 10) * 10 : 0;
};

const unique = (list) => [...new Set(list.filter(Boolean))];

export const tripNumbers = (days, { cruise = false, main = false } = {}) => {
  const countries = unique(days.map((d) => d.country)).map(countryName);
  const land = days.filter((d) => !d.sea);
  return {
    days: days.length,
    countries,
    // בהפלגה: ימים בנמל (עם שעת הגעה). בטיול אחר: כמה מקומות שונים
    ports: cruise ? unique(days.filter((d) => d.arrive && !d.disembark && d.id !== 'disembark').map((d) => d.place)).length : 0,
    places: unique(land.map((d) => d.place)).length,
    seaDays: days.filter((d) => d.sea).length,
    km: routeKm(days, { main }),
  };
};

// מיומן הזיכרונות: היום עם הכי הרבה תמונות
export const busiestDay = (journalDays) => {
  let best = null;
  journalDays.forEach((d) => {
    if (d.photos.length && (!best || d.photos.length > best.photos)) best = { date: d.date, photos: d.photos.length };
  });
  return best;
};

// השורות לתצוגה: רק מה שיש בו משהו
export const numberRows = (n, { cruise = false, journal = null } = {}) => {
  const rows = [{ label: 'ימים', value: n.days }];
  if (n.countries.length) rows.push({ label: n.countries.length === 1 ? 'מדינה' : 'מדינות', value: n.countries.length, note: n.countries.join(', ') });
  if (cruise && n.ports) rows.push({ label: 'נמלים', value: n.ports });
  if (!cruise && n.places > 1) rows.push({ label: 'מקומות', value: n.places });
  if (n.seaDays) rows.push({ label: 'ימים בים', value: n.seaDays });
  if (n.km) rows.push({ label: 'ק״מ', value: n.km.toLocaleString('he-IL'), note: 'בקו ישר בין המקומות' });
  if (journal) {
    if (journal.photos) rows.push({ label: 'תמונות ביומן', value: journal.photos });
    if (journal.notes) rows.push({ label: 'שורות ביומן', value: journal.notes });
    if (journal.people?.length) rows.push({ label: 'משתתפים ביומן', value: journal.people.length });
  }
  return rows;
};
