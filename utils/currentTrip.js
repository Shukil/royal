const fileTrip = require('./tripSchedule.json');
const { validateTrip, plainTrip } = require('./tripDefinition');

// הטיול שהשרת עובד איתו עכשיו. אם יש במסד טיול ראשי (primary) הוא נטען בהפעלת השרת
// ומתרענן כל כמה דקות. כל עוד אין (לפני סקריפט המעבר, ובבדיקות) השרת עובד עם utils/tripSchedule.json,
// כך שההפלגה נראית בדיוק כמו קודם בשני המקרים.
// get() מחזיר את הטיול מהזיכרון, בלי לפנות למסד, כך שאפשר לקרוא לו בכל בקשה
const REFRESH_MS = 5 * 60 * 1000;

// המודל נטען רק כשצריך את המסד: הבדיקות של האתר (cruise-frontend) קוראות את utils/trip.js בלי mongoose
const Trip = () => require('../models/Trip');

const FALLBACK = Object.freeze(plainTrip(fileTrip));
const fileErrors = validateTrip(FALLBACK);
if (fileErrors.length) throw new Error(`utils/tripSchedule.json לא תקין:\n${fileErrors.join('\n')}`);

let current = FALLBACK;
let timer = null;

const get = () => current;
// המזהה של הטיול במסד, או null כשעובדים עם הקובץ
const id = () => current._id;

// טוען את הטיול הראשי מהמסד. טיול שלא עובר את הבדיקה לא נטען (נשאר מה שהיה), עם הודעה בלוג
const load = async () => {
  const doc = await Trip().findOne({ primary: true }).sort({ createdAt: 1 }).lean();
  if (!doc) return current;
  const trip = plainTrip(doc);
  const errors = validateTrip(trip);
  if (errors.length) {
    console.error(`Trip ${trip.slug} in the database is not valid, keeping the previous one:\n${errors.join('\n')}`);
    return current;
  }
  const changed = trip._id !== current._id;
  current = trip;
  // טיול חדש (בפעם הראשונה אחרי המעבר, או בהפעלת השרת): נתונים שנוצרו בלי טיול משויכים אליו.
  // בדרך כלל אין כאלה, חוץ ממה שנוצר באתר בזמן שסקריפט המעבר רץ
  if (changed) await require('./tripMigration').assignTrip(trip._id);
  return current;
};

// רענון מדי פעם, כדי ששינוי בטיול (או הרצת סקריפט המעבר) ייכנס בלי להפעיל מחדש את השרת
const startRefresh = () => {
  if (timer) return;
  timer = setInterval(() => load().catch((err) => console.error('Trip refresh failed', err.message)), REFRESH_MS);
  timer.unref();
};

// לבדיקות: חזרה לטיול מהקובץ
const reset = () => { current = FALLBACK; };

module.exports = { get, id, load, startRefresh, reset, FALLBACK };
