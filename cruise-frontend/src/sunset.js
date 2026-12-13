// שעת השקיעה לכל יום של הטיול, מחושבת בטלפון לפי מיקום ותאריך, כך שהיא עובדת גם בלי אינטרנט.
// החישוב לפי הנוסחה של SunCalc (Vladimir Agafonkin, רישיון BSD), עם השמש 0.833 מעלות מתחת לאופק.
// בימים בים ובערבים שהספינה כבר יצאה, המיקום הוא בערך איפה שהספינה תהיה, אז השעה מעוגלת
const RAD = Math.PI / 180;
const DAY_MS = 864e5;
const J1970 = 2440588;
const J2000 = 2451545;
const J0 = 0.0009;
const OBLIQUITY = RAD * 23.4397;

const toDays = (ms) => ms / DAY_MS - 0.5 + J1970 - J2000;
const fromJulian = (j) => (j + 0.5 - J1970) * DAY_MS;
const meanAnomaly = (d) => RAD * (357.5291 + 0.98560028 * d);
const eclipticLongitude = (m) => {
  const center = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  return m + center + RAD * 102.9372 + Math.PI;
};
const approxTransit = (ht, lw, n) => J0 + (ht + lw) / (2 * Math.PI) + n;
const solarTransit = (ds, m, l) => J2000 + ds + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);

// מתי השמש שוקעת ביום של ms (אלפיות שנייה), בקו רוחב ואורך נתונים. מחזיר אלפיות שנייה, או null כשאין שקיעה
export const sunsetAt = (ms, lat, lon) => {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const n = Math.round(toDays(ms) - J0 - lw / (2 * Math.PI));
  const ds = approxTransit(0, lw, n);
  const m = meanAnomaly(ds);
  const l = eclipticLongitude(m);
  const dec = Math.asin(Math.sin(OBLIQUITY) * Math.sin(l));
  const cosW = (Math.sin(-0.833 * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cosW < -1 || cosW > 1) return null;
  return fromJulian(solarTransit(approxTransit(Math.acos(cosW), lw, n), m, l));
};

const offsetMinutes = (tz) => {
  const [, sign, h, m] = /^([+-])(\d\d):(\d\d)$/.exec(tz) || [];
  return sign ? (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) : 0;
};
const clock = (ms, tz) => {
  const local = new Date(ms + offsetMinutes(tz) * 60000);
  return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
};

const ROME = { lat: 41.9028, lon: 12.4964, tip: 'בטרסה של פינצ׳ו מעל פיאצה דל פופולו, או בגבעת ג׳ניקולו' };
// איפה רואים את השקיעה בכל יום. ספינה בים: המיקום המשוער שלה בשעת השקיעה
const PLACES = {
  'rome-1': ROME,
  'rome-2': ROME,
  'rome-3': ROME,
  embark: { lat: 40.6, lon: 12.2, atSea: true },
  'sea-1': { lat: 37.5, lon: 19.0, atSea: true },
  santorini: {
    lat: 36.4166, lon: 25.4315,
    tip: 'באויה הכי מפורסם וצפוף מאוד, כדאי להגיע שעה לפני. מפירה ומאימרוביגלי החזרה לרכבל קלה יותר',
  },
  kusadasi: { lat: 37.8633, lon: 27.25545 },
  mykonos: { lat: 37.6, lon: 24.6 },
  'sea-2': { lat: 38.3, lon: 17.5, atSea: true },
  naples: { lat: 40.83812, lon: 14.25858 },
  disembark: { lat: 41.9028, lon: 12.4964 },
};

const at = (day, time) => Date.parse(`${day.date}T${time}:00${day.tz}`);

// השקיעה ביום של הטיול: השעה המקומית, האם הספינה כבר בים, ואיפה כדאי לראות אותה
// ביום שאין לו מקום כאן (כל טיול אחר), לפי המקום שמנהלי האתר בחרו לו בדף "טיולים"
export const sunsetForDay = (day) => {
  const place = PLACES[day.id] ?? (Number.isFinite(day.lat) && Number.isFinite(day.lon) ? { lat: day.lat, lon: day.lon } : null);
  if (!place) return null;
  const ms = sunsetAt(at(day, '12:00'), place.lat, place.lon);
  if (ms === null) return null;
  const aboard = day.boardBy || day.depart;
  const onShip = place.atSea || Boolean(day.depart && aboard && ms > at(day, aboard));
  const tip = onShip ? 'מהסיפון העליון, הספינה כבר בים' : place.tip || null;
  return { time: clock(ms, day.tz), approx: onShip, tip };
};
