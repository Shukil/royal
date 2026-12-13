const fileTrip = require('./tripSchedule.json');
const { validateTrip, plainTrip } = require('./tripDefinition');
const { tripStore } = require('./tripContext');

// הטיול שהשרת עובד איתו עכשיו.
// - בתוך בקשה של משתמש מחובר (או עבודת רקע של טיול מסוים): הטיול שנבחר לה (utils/tripContext.js).
// - מחוץ לבקשה: הטיול הראשי (primary), שנטען מהמסד בהפעלת השרת ומתרענן כל כמה דקות.
// כל עוד אין טיול במסד (לפני סקריפט המעבר, ובבדיקות) השרת עובד עם utils/tripSchedule.json, כמו קודם.
// get() מחזיר את הטיול מהזיכרון, בלי לפנות למסד, כך שאפשר לקרוא לו בכל בקשה
const REFRESH_MS = 5 * 60 * 1000;

// המודל נטען רק כשצריך את המסד: הבדיקות של האתר (cruise-frontend) קוראות את utils/trip.js בלי mongoose
const Trip = () => require('../models/Trip');

const FALLBACK = Object.freeze(plainTrip(fileTrip));
const fileErrors = validateTrip(FALLBACK);
if (fileErrors.length) throw new Error(`utils/tripSchedule.json לא תקין:\n${fileErrors.join('\n')}`);

// מזהה שלא שייך לאף טיול: משתמש בלי אף טיול לא רואה שום נתון
const NO_TRIP = '000000000000000000000000';

let primary = FALLBACK;
let timer = null;
// טיולים שאינם הראשי, לפי מזהה: { trip, at }
const cache = new Map();

const get = () => tripStore()?.trip || primary;
// המזהה של הטיול במסד, או null כשעובדים עם הקובץ
const id = () => {
  const store = tripStore();
  if (store) return store.trip ? store.trip._id : (primary._id ? NO_TRIP : null);
  return primary._id;
};
const primaryTrip = () => primary;
const isPrimary = (tripId) => Boolean(tripId) && String(tripId) === String(primary._id);

// טוען את הטיול הראשי מהמסד. טיול שלא עובר את הבדיקה לא נטען (נשאר מה שהיה), עם הודעה בלוג
const load = async () => {
  const doc = await Trip().findOne({ primary: true }).sort({ createdAt: 1 }).lean();
  if (!doc) return primary;
  const trip = plainTrip(doc);
  const errors = validateTrip(trip);
  if (errors.length) {
    console.error(`Trip ${trip.slug} in the database is not valid, keeping the previous one:\n${errors.join('\n')}`);
    return primary;
  }
  const changed = trip._id !== primary._id;
  primary = trip;
  // טיול חדש (בפעם הראשונה אחרי המעבר, או בהפעלת השרת): נתונים שנוצרו בלי טיול משויכים אליו.
  // בדרך כלל אין כאלה, חוץ ממה שנוצר באתר בזמן שסקריפט המעבר רץ
  if (changed) await require('./tripMigration').assignTrip(trip._id);
  return primary;
};

// טיול לפי מזהה (מהזיכרון, ומהמסד אחת לכמה דקות). null אם אין כזה או שהוא לא תקין
const byId = async (tripId) => {
  if (!tripId) return null;
  const key = String(tripId);
  if (key === String(primary._id)) return primary;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < REFRESH_MS) return hit.trip;
  const doc = /^[a-f0-9]{24}$/.test(key) ? await Trip().findById(key).lean() : null;
  let trip = null;
  if (doc) {
    trip = plainTrip(doc);
    const errors = validateTrip(trip);
    if (errors.length) {
      console.error(`Trip ${trip.slug} in the database is not valid:\n${errors.join('\n')}`);
      trip = hit?.trip || null;
    }
  }
  cache.set(key, { trip, at: Date.now() });
  return trip;
};

// אחרי עריכה של טיול (routes/adminTrips.js): הגרסה החדשה נטענת בבקשה הבאה
const forget = (tripId) => cache.delete(String(tripId));

// רענון מדי פעם, כדי ששינוי בטיול (או הרצת סקריפט המעבר) ייכנס בלי להפעיל מחדש את השרת
const startRefresh = () => {
  if (timer) return;
  timer = setInterval(() => load().catch((err) => console.error('Trip refresh failed', err.message)), REFRESH_MS);
  timer.unref();
};

// לבדיקות: חזרה לטיול מהקובץ
const reset = () => {
  primary = FALLBACK;
  cache.clear();
};

module.exports = { get, id, load, byId, forget, primaryTrip, isPrimary, startRefresh, reset, FALLBACK, NO_TRIP };
