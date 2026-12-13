// לוח ימי הטיול: תאריך, אזור זמן ושעות הנמל של כל יום, והטווחים שנגזרים מהם.
// הכול מחושב מהטיול הנוכחי (utils/currentTrip.js): הטיול מהמסד, או utils/tripSchedule.json כשעוד אין טיול במסד.
// tz: ההפרש מ-UTC באותו יום. השעות (arrive, depart, boardBy) בשעון המקומי של אותו יום.
// embark: יום העלייה לספינה. sea: יום בים.
//
// TRIP_DAYS, TRIP_RANGE וכו' הם getters: הם מחושבים מחדש כשהטיול משתנה. לכן קוראים אותם
// בזמן הבקשה (trip.TRIP_RANGE) ולא שומרים אותם במשתנה בזמן טעינת הקובץ
const currentTrip = require('./currentTrip');

const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

// "2027-07-29" -> "29.07.2027"
const formatDate = (date) => date.split('-').reverse().join('.');

const derive = (trip) => {
  const days = trip.days;
  const byId = new Map(days.map((d) => [d.id, d]));
  const embark = days.find((d) => d.embark) || days[0];
  const last = days.at(-1);
  return {
    TRIP_DAYS: days,
    // אירועים בלו"ז מותרים משבועיים לפני היום הראשון (הטיסה) ועד היום האחרון
    TRIP_RANGE: { min: addDays(days[0].date, -14), max: last.date },
    // ימי ההפלגה (מהעלייה לספינה ועד הירידה): רק בהם אפשר לעדכן את שעון הספינה
    CRUISE_RANGE: { min: embark.date, max: last.date },
    // ימים שבהם צריך לעלות לספינה עד שעה מסוימת: יום העלייה וימי הנמל
    PORT_DAYS: days.filter((d) => d.boardBy).map((d) => d.date),
    // ימים שאפשר לבנות להם תוכנית (כל ימי הטיול חוץ מהימים בים)
    PLAN_DAYS: days.filter((d) => !d.sea).map((d) => d.date),
    // משימות קבועות בימי הטיול (לפי systemKey, כך שלא נוצרות פעמיים). אפשר לסמן ולערוך אותן כמו כל משימה
    SYSTEM_TASKS: (trip.systemTasks || []).filter((t) => byId.has(t.day)).map((t) => ({
      systemKey: t.systemKey,
      title: t.title,
      due: byId.get(t.day).date,
      note: t.note || '',
    })),
    // אירועים קבועים בלו"ז לכולם (לפי systemKey). בלי שעה: שעת ההפלגה מאותו יום.
    // הטיסות של המשפחות הן גם אירועים קבועים, אבל הן נשמרות רק במסד (utils/tripData.js), כי המאגר ציבורי
    SYSTEM_EVENTS: (trip.systemEvents || []).filter((e) => byId.has(e.day)).map((e) => ({
      systemKey: e.systemKey,
      type: 'all',
      family: null,
      title: e.title,
      date: byId.get(e.day).date,
      time: e.time || byId.get(e.day).depart || '',
      endTime: '',
      location: e.location || '',
      description: e.description || '',
    })),
  };
};

// מחשבים פעם אחת לכל גרסה של כל טיול (כל בקשה רצה בטיול שלה, utils/tripContext.js)
const cache = new WeakMap();
const derived = () => {
  const trip = currentTrip.get();
  if (!cache.has(trip)) cache.set(trip, derive(trip));
  return cache.get(trip);
};

const dayById = (id) => {
  const day = derived().TRIP_DAYS.find((d) => d.id === id);
  if (!day) throw new Error(`אין יום בשם ${id} בטיול`);
  return day;
};

// היום בטיול לפי תאריך ("2027-08-17"), או undefined
const dayByDate = (date) => derived().TRIP_DAYS.find((d) => d.date === date);

module.exports = { dayById, dayByDate, formatDate, current: () => currentTrip.get() };
for (const key of ['TRIP_DAYS', 'TRIP_RANGE', 'CRUISE_RANGE', 'PORT_DAYS', 'PLAN_DAYS', 'SYSTEM_TASKS', 'SYSTEM_EVENTS']) {
  Object.defineProperty(module.exports, key, { enumerable: true, get: () => derived()[key] });
}
