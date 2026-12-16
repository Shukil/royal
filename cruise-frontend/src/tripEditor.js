// המסך של יצירה ועריכה של טיול (AdminTrips.jsx): הטופס, הימים שלו ומה שנשלח לשרת.
// בלי React, כדי שאפשר יהיה לבדוק (tripEditor.test.js). השרת בודק הכול שוב (utils/tripInput.js)

export const KINDS = [
  { value: 'cruise', label: 'הפלגה', emoji: '🚢' },
  { value: 'flight', label: 'טיסה', emoji: '✈️' },
  { value: 'land', label: 'טיול בארץ', emoji: '🏞️' },
];
export const kindLabel = (kind) => KINDS.find((k) => k.value === kind)?.label || kind;

// כמו בשרת
export const MAX_DAYS = 60;
export const LIMITS = { name: 80, ship: 60, place: 60, emoji: 8, kicker: 80, note: 400, emergencyLabel: 60, emergencyNumber: 24, emergencyNote: 600 };
export const MAX_EMERGENCY_LINES = 12;

// אזורי זמן: ההפרש מ-UTC. ליד המוכרים כתוב איפה, כדי שלא צריך לחשב
const TZ_HINTS = {
  '-05:00': 'ניו יורק בחורף',
  '-04:00': 'ניו יורק בקיץ',
  '+00:00': 'לונדון בחורף',
  '+01:00': 'לונדון בקיץ, מרכז אירופה בחורף',
  '+02:00': 'ישראל בחורף, מרכז אירופה בקיץ',
  '+03:00': 'ישראל בקיץ, יוון וטורקיה בקיץ',
  '+04:00': 'דובאי',
  '+07:00': 'תאילנד',
};
const pad = (n) => String(n).padStart(2, '0');
const tzOf = (minutes) => `${minutes < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`;
// כל השעות העגולות, ועוד המקומות שההפרש שלהם בחצאי שעות (הודו, איראן, נפאל...)
const HALF_HOURS = ['-03:30', '+03:30', '+04:30', '+05:30', '+05:45', '+06:30', '+09:30', '+10:30'];
const minutesOf = (tz) => (tz[0] === '-' ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(4)));
export const TZ_OPTIONS = [
  ...Array.from({ length: 14 + 12 + 1 }, (_, i) => tzOf((i - 12) * 60)),
  ...HALF_HOURS,
].sort((a, b) => minutesOf(a) - minutesOf(b))
  .map((tz) => ({ value: tz, label: `UTC${tz}${TZ_HINTS[tz] ? ` · ${TZ_HINTS[tz]}` : ''}` }));
export const DEFAULT_TZ = '+03:00';

const DAY_MS = 24 * 60 * 60 * 1000;
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const validDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date || '') && !Number.isNaN(Date.parse(`${date}T00:00:00Z`));

// כמה ימים מ-start עד end (כולל שניהם), או 0 כשהטווח לא תקין
export const dayCount = (start, end) => {
  if (!validDate(start) || !validDate(end) || end < start) return 0;
  return Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;
};

let seq = 0;
const newKey = () => `new-${++seq}`;

// סוג היום, בהפלגה: עלייה לספינה, יום בים, או יום רגיל (לפני ההפלגה, או יום בנמל אחריה)
const typeOf = (d) => (d.embark ? 'embark' : d.sea ? 'sea' : 'land');

const blankDay = (date, tz) => ({
  key: newKey(), id: null, date, tz, type: 'land', place: '', emoji: '', kicker: '', note: '', arrive: '', depart: '', boardBy: '',
  lat: null, lon: null, weatherPlace: '', country: '',
});

// מספר חירום בטופס (תיאור, מספר, והאם זה ווטסאפ)
export const blankLine = () => ({ key: newKey(), label: '', number: '', whatsapp: false });

export const newForm = () => ({
  id: null, name: '', kind: 'land', ship: '', primary: false, version: null, start: '', end: '', tz: DEFAULT_TZ, days: [],
  emergencyLines: [], emergencyNote: '', off: [],
});

// טיול מהשרת לטופס
export const fromTrip = (trip) => ({
  id: trip.id,
  name: trip.name || '',
  kind: trip.kind,
  ship: trip.ship || '',
  primary: Boolean(trip.primary),
  version: trip.updatedAt || null,
  start: trip.days[0]?.date || '',
  end: trip.days.at(-1)?.date || '',
  tz: trip.days.at(-1)?.tz || DEFAULT_TZ,
  days: trip.days.map((d) => ({
    key: d.id,
    id: d.id,
    date: d.date,
    tz: d.tz,
    type: typeOf(d),
    place: d.place || '',
    emoji: d.emoji || '',
    kicker: d.kicker || '',
    note: d.note || '',
    arrive: d.arrive || '',
    depart: d.depart || '',
    boardBy: d.boardBy || '',
    // המקום לתחזית מזג האוויר (geocode.js)
    lat: Number.isFinite(d.lat) ? d.lat : null,
    lon: Number.isFinite(d.lon) ? d.lon : null,
    weatherPlace: d.weatherPlace || '',
    // המדינה (it, gr), מהעיר שנבחרה לתחזית או מלוח ההפלגה, בשביל החגים הלאומיים
    country: d.country || '',
  })),
  emergencyLines: (trip.emergency?.lines || []).map((l) => ({ key: newKey(), label: l.label, number: l.number, whatsapp: Boolean(l.whatsapp) })),
  emergencyNote: trip.emergency?.note || '',
  // החלקים שכבויים בטיול (utils/tripSections.json)
  off: Array.isArray(trip.off) ? trip.off : [],
});

// שינוי התאריכים: הימים נשארים לפי הסדר (מה שכבר נכתב בהם נשאר), ומקבלים את התאריכים החדשים.
// ימים חדשים נוספים בסוף, וכשהטווח מתקצר יורדים ימים מהסוף
export const withRange = (form, start, end) => {
  const count = Math.min(dayCount(start, end), MAX_DAYS);
  if (!count) return { ...form, start, end };
  const days = Array.from({ length: count }, (_, i) => {
    const date = addDays(start, i);
    const old = form.days[i];
    return old ? { ...old, date } : blankDay(date, form.days.at(-1)?.tz || form.tz);
  });
  return { ...form, start, end, days };
};

// התפקיד של יום, לפי סוג הטיול והמקום שלו: איזה שדות שעה מוצגים בו
export const dayRole = (form, i) => {
  if (form.kind !== 'cruise') return 'day';
  const day = form.days[i];
  if (day.type === 'embark') return 'embark';
  if (day.type === 'sea') return 'sea';
  const embarkAt = form.days.findIndex((d) => d.type === 'embark');
  return embarkAt >= 0 && i > embarkAt ? 'port' : 'before';
};

export const TIME_FIELDS = {
  embark: [['depart', 'הפלגה'], ['boardBy', 'לעלות עד']],
  port: [['arrive', 'הגעה לנמל'], ['depart', 'הפלגה'], ['boardBy', 'חזרה לספינה עד']],
};

// הטופס לגוף הבקשה לשרת
export const toPayload = (form) => ({
  name: form.name,
  kind: form.kind,
  ship: form.kind === 'cruise' ? form.ship : '',
  ...(form.version ? { version: form.version } : {}),
  days: form.days.map((d, i) => {
    const role = dayRole(form, i);
    const times = Object.fromEntries((TIME_FIELDS[role] || []).map(([key]) => [key, d[key] || '']));
    return {
      ...(d.id ? { id: d.id } : {}),
      date: d.date,
      tz: d.tz,
      ...(form.kind === 'cruise' && d.type === 'embark' ? { embark: true } : {}),
      ...(form.kind === 'cruise' && d.type === 'sea' ? { sea: true } : {}),
      place: d.place,
      emoji: d.emoji,
      kicker: d.kicker,
      note: d.note,
      lat: Number.isFinite(d.lat) ? d.lat : null,
      lon: Number.isFinite(d.lon) ? d.lon : null,
      weatherPlace: d.weatherPlace || '',
      country: d.country || '',
      ...times,
    };
  }),
  emergency: {
    lines: (form.emergencyLines || [])
      .filter((l) => l.label.trim() || l.number.trim())
      .map((l) => ({ label: l.label, number: l.number, whatsapp: Boolean(l.whatsapp) })),
    note: form.emergencyNote || '',
  },
  off: form.off || [],
});

// בדיקה מהירה לפני השליחה (השרת בודק הכול, וזה רק כדי לא לשלוח טופס ריק)
export const formProblem = (form) => {
  if (form.name.trim().length < 2) return 'יש לכתוב שם לטיול';
  if (!form.start || !form.end) return 'יש לבחור תאריך התחלה ותאריך סיום';
  if (form.end < form.start) return 'תאריך הסיום צריך להיות אחרי תאריך ההתחלה';
  if (dayCount(form.start, form.end) > MAX_DAYS) return `טיול יכול להיות עד ${MAX_DAYS} ימים`;
  if (form.kind === 'cruise' && !form.days.some((d) => d.type === 'embark')) return 'בהפלגה צריך לסמן את יום העלייה לספינה';
  return null;
};
