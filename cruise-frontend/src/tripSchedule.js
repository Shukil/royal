// לוח ימי הטיול מהשרת (utils/tripSchedule.json): המקור היחיד לתאריכים, לאזורי הזמן ולשעות הנמל.
// השרת והאתר קוראים את אותו קובץ. כאן הוא נכנס לאתר בזמן הבנייה, כך שהוא זמין מיד,
// גם בלי אינטרנט על הספינה וגם כשהשרת ב-Render עוד מתעורר.
// כל שאר הקבצים באתר לוקחים מכאן תאריכים ושעות, ולא כותבים אותם בעצמם
import schedule from '../../utils/tripSchedule.json';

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

// כל יום: id, date, tz, ולפי הצורך embark, sea, arrive, depart, boardBy. בנוסף weekday בעברית
export const scheduleDays = schedule.days.map((d) => ({ ...d, weekday: weekdayOf(d.date) }));

export const scheduleDay = (id) => {
  const day = scheduleDays.find((d) => d.id === id);
  if (!day) throw new Error(`אין יום בשם ${id} בלוח הטיול`);
  return day;
};

export const firstDay = scheduleDays[0];
export const lastDay = scheduleDays.at(-1);
export const embarkDay = scheduleDays.find((d) => d.embark);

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
