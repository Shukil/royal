// לוח ימי הטיול: תאריך, אזור זמן ושעות הנמל של כל יום. המקום היחיד שבו מוגדרים התאריכים:
// השרת קורא אותו מכאן, והאתר מייבא את אותו קובץ JSON בזמן הבנייה (cruise-frontend/src/tripSchedule.js),
// כך שאין שתי רשימות שצריך לשמור מתואמות. ההסברים והטקסטים של כל יום נמצאים באתר, לפי id.
// tz: ההפרש מ-UTC באותו יום. השעות (arrive, depart, boardBy) בשעון המקומי של אותו יום.
// embark: יום העלייה לספינה. sea: יום בים
const { days: TRIP_DAYS } = require('./tripSchedule.json');

const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

const dayById = (id) => {
  const day = TRIP_DAYS.find((d) => d.id === id);
  if (!day) throw new Error(`אין יום בשם ${id} ב-tripSchedule.json`);
  return day;
};

const EMBARK = TRIP_DAYS.find((d) => d.embark);
const LAST_DAY = TRIP_DAYS.at(-1);

// תאריכי הטיול. אירועים בלו"ז מותרים משבועיים לפני היום הראשון (הטיסה) ועד הירידה מהספינה
const TRIP_RANGE = { min: addDays(TRIP_DAYS[0].date, -14), max: LAST_DAY.date };

// ימי ההפלגה (מהעלייה לספינה ועד הירידה): רק בהם אפשר לעדכן את שעון הספינה
const CRUISE_RANGE = { min: EMBARK.date, max: LAST_DAY.date };

// ימים שבהם צריך לעלות לספינה עד שעה מסוימת: יום העלייה וימי הנמל
const PORT_DAYS = TRIP_DAYS.filter((d) => d.boardBy).map((d) => d.date);

// ימים שאפשר לבנות להם תוכנית (כל ימי הטיול חוץ מהימים בים)
const PLAN_DAYS = TRIP_DAYS.filter((d) => !d.sea).map((d) => d.date);

// "2027-07-29" -> "29.07.2027"
const formatDate = (date) => date.split('-').reverse().join('.');

// משימות קבועות בימי הטיול (לפי systemKey, כך שלא נוצרות פעמיים). אפשר לסמן ולערוך אותן כמו כל משימה
const SYSTEM_TASKS = [
  {
    systemKey: 'pack-for-boarding',
    title: 'לארוז ולהכין תיק יד לעלייה לספינה',
    due: dayById('rome-3').date,
    note: 'בתיק היד: בגד ים, תרופות, מסמכים ומטען. המזוודות הגדולות מגיעות לחדר רק בערב.',
  },
  {
    systemKey: 'tender-tickets',
    title: 'לקחת כרטיס תור לסירות (Tender) בבוקר',
    due: dayById('santorini').date,
    note: 'בסנטוריני יורדים בסירות. את כרטיסי התור מחלקים על הספינה בבוקר.',
  },
  {
    systemKey: 'luggage-out',
    title: 'להוציא את המזוודות הגדולות מחוץ לחדר',
    due: dayById('naples').date,
    note: 'בערב שלפני הירידה, לפי ההנחיות של הספינה. בתיק היד משאירים בגדים למחר ומסמכים.',
  },
];

// אירועים קבועים שנוצרים אוטומטית בלו"ז (לפי systemKey, כך שלא נוצרים פעמיים).
// הטיסות של המשפחות הן גם אירועים קבועים, אבל הן נשמרות רק במסד (utils/tripData.js), כי המאגר ציבורי
const SYSTEM_EVENTS = [
  {
    systemKey: 'cruise-start',
    type: 'all',
    family: null,
    title: '🚢 תחילת ההפלגה · Odyssey of the Seas',
    date: EMBARK.date,
    time: EMBARK.depart,
    endTime: '',
    location: 'נמל צ׳יוויטווקיה (Civitavecchia)',
    description:
      'יום העלייה לספינה. ההפלגה יוצאת בסביבות 15:00–15:30.\nכדאי להגיע לנמל בצהריים: רכבת מ-Roma Termini / San Pietro לצ׳יוויטווקיה (כשעה–שעה ועשרים), או העברה פרטית.\nמזוודות גדולות מוסרים לסבלים במסוף, אז בתיק היד שומרים בגד ים ותרופות.',
  },
];

module.exports = {
  TRIP_DAYS, TRIP_RANGE, CRUISE_RANGE, PORT_DAYS, PLAN_DAYS, SYSTEM_EVENTS, SYSTEM_TASKS, dayById, formatDate,
};
