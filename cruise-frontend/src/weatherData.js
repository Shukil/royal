import { scheduleDays } from './tripSchedule';

// התאריכים של כל יעד, לפי ימי לוח הטיול
// בטיול אחר אין את הימים האלה, ואז אין תאריכים (ולא נופלים בטעינה)
const datesOf = (...ids) => ids.map((id) => scheduleDays.find((d) => d.id === id)?.date).filter(Boolean);

// מזג האוויר הצפוי בכל יעד בתאריכי הטיול.
// climate: ממוצע של 12–22 באוגוסט ב-2016–2025, מנתוני הארכיון של Open-Meteo (ERA5).
//   rainyDays = אחוז הימים עם גשם של 1 מ״מ ומעלה; wind = משב מרבי ממוצע (קמ״ש); sea = טמפ׳ המים (אוגוסט 2025).
// כשהתאריך מתקרב (עד 16 יום לפני) מוצגת במקום זה התחזית האמיתית מ-Open-Meteo (Weather.jsx)
export const weather = {
  rome: {
    lat: 41.9028, lon: 12.4964,
    dates: datesOf('rome-1', 'rome-2', 'rome-3', 'embark'),
    climate: { max: 33, min: 21, rainyDays: 19, wind: 16, sunset: '20:12' },
    tip: 'הימים הכי חמים בטיול. את הקולוסאום והפורום כדאי לעשות בבוקר, ובצהריים לעבור למוזיאונים ולכנסיות הממוזגות. בכנסיות צריך כתפיים וברכיים מכוסות.',
  },
  santorini: {
    lat: 36.4167, lon: 25.4317,
    dates: datesOf('santorini'),
    climate: { max: 28, min: 23, rainyDays: 1, wind: 28, sunset: '20:06', sea: 27 },
    tip: 'באוגוסט נושבת רוח המלטמי הצפונית. היא מקררת, אבל עלולה לעכב את סירות העגינה. על הצוקים אין צל, אז כובע ומים.',
  },
  kusadasi: {
    lat: 37.8579, lon: 27.261,
    dates: datesOf('kusadasi'),
    climate: { max: 33, min: 24, rainyDays: 0, wind: 21, sunset: '20:00', sea: 27.5 },
    tip: 'באפסוס כמעט אין צל והאבנים מחזירות חום. כדאי להגיע עם פתיחת האתר, עם כובע, מים ונעליים נוחות.',
  },
  mykonos: {
    lat: 37.4467, lon: 25.3289,
    dates: datesOf('mykonos'),
    climate: { max: 28, min: 24, rainyDays: 2, wind: 35, sunset: '20:05', sea: 25 },
    tip: 'האי הכי סוער במסלול, בגלל רוח המלטמי. החופים הדרומיים (פלאטיס יאלוס, פרדייס) מוגנים יותר מהרוח. השייט לדלוס מתבטל לפעמים ברוח חזקה.',
  },
  naples: {
    lat: 40.8518, lon: 14.2681,
    dates: datesOf('naples'),
    climate: { max: 31, min: 21.5, rainyDays: 19, wind: 15, sunset: '19:52', sea: 27 },
    tip: 'בפומפיי אין כמעט צל. כדאי להגיע מוקדם, עם מים וכובע. לפעמים יש סופת רעמים קצרה אחר הצהריים.',
  },
};

// קוד מזג אוויר של WMO -> אייקון ותיאור
export const describeWeather = (code) => {
  if (code === 0) return { icon: '☀️', text: 'בהיר' };
  if (code <= 2) return { icon: '🌤️', text: 'מעונן חלקית' };
  if (code === 3) return { icon: '☁️', text: 'מעונן' };
  if (code <= 48) return { icon: '🌫️', text: 'ערפל' };
  if (code <= 57) return { icon: '🌦️', text: 'טפטוף' };
  if (code <= 67) return { icon: '🌧️', text: 'גשם' };
  if (code <= 77) return { icon: '🌨️', text: 'שלג' };
  if (code <= 82) return { icon: '🌦️', text: 'ממטרים' };
  return { icon: '⛈️', text: 'סופת רעמים' };
};
