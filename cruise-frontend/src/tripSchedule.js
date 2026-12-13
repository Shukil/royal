// לוח ימי הטיול: המקור היחיד באתר לתאריכים, לאזורי הזמן ולשעות הנמל, ולמה שמוצג בכל יום.
// הטיול מגיע מהשרת (/api/trip, שנשמר במכשיר ב-tripSync.js), ועד שיש כזה מהעותק שנבנה עם האתר
// (utils/tripSchedule.json, אותו קובץ שהשרת עובד איתו כשאין טיול במסד). כך הוא זמין מיד,
// גם בלי אינטרנט על הספינה וגם כשהשרת ב-Render עוד מתעורר. הוא נקבע פעם אחת בפתיחת האתר,
// ושינוי מהשרת נכנס בפתיחה הבאה. כל שאר הקבצים באתר לוקחים מכאן תאריכים ושעות, ולא כותבים אותם בעצמם
import bundled from '../../utils/tripSchedule.json';
import { TRIP_KEY, pickTrip } from './tripSource';
import { scopedKey } from './tripSelection';
import { featuresFor } from './tripFeatures';

// לכל טיול עותק משלו במכשיר (tripSelection.js)
const readSaved = () => {
  try {
    return localStorage.getItem(scopedKey(TRIP_KEY));
  } catch {
    return null;
  }
};

// הטיול שמוצג: name, kind, ship ו-days
export const trip = pickTrip(readSaved(), bundled);

// אילו חלקים של האתר שייכים לטיול הזה (tripFeatures.js): cruise, main ו-kind
export const features = featuresFor(trip, bundled.slug);

// "2027-08-17" -> "שלישי"
export const weekdayOf = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('he-IL', { weekday: 'long', timeZone: 'UTC' }).replace(/^יום /, '');

// "2027-08-17" -> "17.08"
export const shortDate = (date) => date.split('-').reverse().slice(0, 2).join('.');

// "2027-08-17" -> "17.08.2027"
export const fullDate = (date) => date.split('-').reverse().join('.');

// "12–15.08", או "12.08–03.09" כשהחודשים שונים
export const dateRangeLabel = (from, to) =>
  from.slice(0, 7) === to.slice(0, 7) ? `${from.slice(8)}–${shortDate(to)}` : `${shortDate(from)}–${shortDate(to)}`;

// כל יום: id, date, tz, ולפי הצורך embark, sea, arrive, depart, boardBy, ומה שמוצג בו (place, kicker, note...).
// בנוסף weekday בעברית
export const scheduleDays = trip.days.map((d) => ({ ...d, weekday: weekdayOf(d.date) }));

export const scheduleDay = (id) => {
  const day = scheduleDays.find((d) => d.id === id);
  if (!day) throw new Error(`אין יום בשם ${id} בלוח הטיול`);
  return day;
};

export const firstDay = scheduleDays[0];
export const lastDay = scheduleDays.at(-1);
// יום העלייה לספינה. בטיול שאינו הפלגה (או בהפלגה בלי יום עלייה מסומן) זה היום הראשון, כמו בשרת (utils/trip.js),
// כדי שכל מה שסופר ממנו (ספירה לאחור, "לפני ההפלגה") יעבוד ולא יפיל את האתר
export const embarkDay = scheduleDays.find((d) => d.embark) || scheduleDays[0];

// הימים לפני ההפלגה (ברומא), עד יום העלייה לספינה כולל
export const beforeCruiseDays = scheduleDays.slice(0, scheduleDays.indexOf(embarkDay) + 1);

// מספר היום בהפלגה: יום העלייה הוא יום 1
export const cruiseDayNumber = (id) => scheduleDays.findIndex((d) => d.id === id) - scheduleDays.indexOf(embarkDay) + 1;

// שעות הנמל לתצוגה: "09:00–23:00"
export const portHours = (day) => `${day.arrive}–${day.depart}`;

// הטווח שבו אפשר להוסיף אירועים בלו"ז, כמו בשרת (TRIP_RANGE ב-utils/trip.js):
// משבועיים לפני היום הראשון ועד היום האחרון. השרת שולח אותו גם בתשובה, וזה רק לפני שהתשובה מגיעה
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
export const eventRange = { min: addDays(firstDay.date, -14), max: lastDay.date };
