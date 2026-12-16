// מאיפה האתר לוקח את הטיול: הטיול מהשרת (/api/trip) שנשמר במכשיר בפעם האחרונה,
// ואם אין (פתיחה ראשונה, או שהשמור לא תקין) העותק שנבנה עם האתר (utils/tripSchedule.json).
// כך האתר נפתח מיד, גם בלי אינטרנט על הספינה וגם כשהשרת ב-Render עוד מתעורר.
// בלי React ובלי דפדפן, כדי שאפשר יהיה לבדוק (tripSource.test.js)
export const TRIP_KEY = 'trip';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TZ_RE = /^[+-]\d{2}:\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

// טיול שאפשר להציג: ימים רצופים עם id, תאריך ואזור זמן, ושעות תקינות.
// טיול שלא עובר את הבדיקה לא נשמר ולא מוצג, והאתר נשאר עם מה שהיה לו
export const isUsableTrip = (trip) => {
  const days = trip?.days;
  if (!Array.isArray(days) || !days.length) return false;
  const ids = new Set();
  return days.every((d, i) => {
    if (!d || typeof d.id !== 'string' || !d.id || ids.has(d.id)) return false;
    ids.add(d.id);
    if (!DATE_RE.test(d.date || '') || !TZ_RE.test(d.tz || '')) return false;
    if (['arrive', 'depart', 'boardBy'].some((k) => d[k] && !TIME_RE.test(d[k]))) return false;
    return i === 0 || Date.parse(d.date) - Date.parse(days[i - 1].date) === DAY_MS;
  });
};

// מה שמשנה את מה שמוצג באתר (בלי מזהים ותאריך עדכון)
const shown = (trip) => JSON.stringify({ name: trip.name, kind: trip.kind, ship: trip.ship, days: trip.days, emergency: trip.emergency || null, off: trip.off || [] });
export const sameTrip = (a, b) => Boolean(a) && Boolean(b) && shown(a) === shown(b);

// raw: הטקסט השמור במכשיר (או null). bundled: העותק שנבנה עם האתר
export const pickTrip = (raw, bundled) => {
  try {
    const saved = JSON.parse(raw || 'null');
    if (isUsableTrip(saved)) return saved;
  } catch {
    // שמור לא תקין: משתמשים בעותק של האתר
  }
  return bundled;
};
