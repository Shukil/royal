const Family = require('../models/Family');
const Cabin = require('../models/Cabin');
const Event = require('../models/Event');

// טעינת נתוני הטיול האישיים למסד: המשפחות, החדרים ומי משובץ בהם, והטיסה של כל משפחה.
// הנתונים האלה לא נשמרים בקוד כי המאגר ציבורי. הקובץ האמיתי (trip-data.json) לא נכנס ל-git,
// ו-trip-data.example.json הוא דוגמה עם נתונים מומצאים (משמש גם בבדיקות).
// overwrite: true מעדכן נתונים שכבר קיימים במסד; false רק מוסיף מה שחסר
//
// מבנה הקובץ:
// {
//   "families": [{ "key": "...", "label": "משפחת ...", "lastNames": ["..."] }],
//   "cabins":   [{ "number": "12345", "type": "interior", "firstNames": ["..."] }],
//   "flights":  [{ "family": "...", "title": "...", "date": "YYYY-MM-DD", "time": "HH:MM", "endTime": "HH:MM",
//                  "location": "...", "description": "..." }]
// }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(\d{2}:\d{2})?$/;

// בודק את המבנה לפני שכותבים משהו למסד. מחזיר רשימת שגיאות (ריקה אם הכול תקין)
const validateTripData = (data) => {
  const errors = [];
  if (!data || typeof data !== 'object') return ['הקובץ צריך להכיל אובייקט JSON'];
  const families = data.families || [];
  const cabins = data.cabins || [];
  const flights = data.flights || [];
  const keys = new Set(families.map((f) => f.key));
  families.forEach((f, i) => {
    if (!f.key || !f.label) errors.push(`families[${i}]: חסר key או label`);
    if (f.lastNames && !Array.isArray(f.lastNames)) errors.push(`families[${i}]: lastNames צריך להיות רשימה`);
  });
  cabins.forEach((c, i) => {
    if (!/^\d{3,6}$/.test(String(c.number || ''))) errors.push(`cabins[${i}]: מספר חדר לא תקין`);
    if (c.firstNames && !Array.isArray(c.firstNames)) errors.push(`cabins[${i}]: firstNames צריך להיות רשימה`);
  });
  flights.forEach((f, i) => {
    if (!f.family || !f.title) errors.push(`flights[${i}]: חסר family או title`);
    if (!DATE_RE.test(String(f.date || ''))) errors.push(`flights[${i}]: תאריך לא תקין`);
    if (!TIME_RE.test(f.time || '') || !TIME_RE.test(f.endTime || '')) errors.push(`flights[${i}]: שעה לא תקינה`);
    if (f.family && keys.size && !keys.has(f.family)) errors.push(`flights[${i}]: המשפחה ${f.family} לא מופיעה ב-families`);
  });
  return errors;
};

// הטיסות הן אירועים קבועים בלו"ז, עם systemKey שמתחיל ב-flight- (כך האתר מזהה אותן לטיימר)
const flightKey = (flight) => flight.systemKey || `flight-${flight.family}`;

const importTripData = async (data, { overwrite = true } = {}) => {
  const errors = validateTripData(data);
  if (errors.length) throw new Error(`נתוני הטיול לא תקינים:\n${errors.join('\n')}`);
  const counts = { families: 0, cabins: 0, flights: 0 };

  // אחת אחרי השנייה, כדי שסדר המשפחות במסד (לפי createdAt) יהיה כמו בקובץ
  for (const [i, f] of (data.families || []).entries()) {
    const lastNames = f.lastNames || [];
    const res = await Family.updateOne(
      { key: f.key },
      overwrite
        ? { $set: { label: f.label, lastNames }, $setOnInsert: { createdAt: new Date(Date.now() + i) } }
        : { $setOnInsert: { label: f.label, lastNames, createdAt: new Date(Date.now() + i) } },
      { upsert: true },
    );
    // משפחה שכבר קיימת בלי שמות משפחה מקבלת אותם גם כשלא דורסים
    const filled = overwrite || res.upsertedCount ? res : await Family.updateOne(
      { key: f.key, $or: [{ lastNames: { $exists: false } }, { lastNames: { $size: 0 } }] },
      { $set: { lastNames } },
    );
    if (res.upsertedCount || res.modifiedCount || filled.modifiedCount) counts.families += 1;
  }

  for (const c of data.cabins || []) {
    const fields = { type: c.type || '', firstNames: c.firstNames || [] };
    const res = await Cabin.updateOne(
      { number: String(c.number) },
      overwrite ? { $set: fields } : { $setOnInsert: fields },
      { upsert: true },
    );
    if (res.upsertedCount || res.modifiedCount) counts.cabins += 1;
  }

  for (const f of data.flights || []) {
    const fields = {
      type: 'family',
      family: f.family,
      title: f.title,
      date: f.date,
      time: f.time || '',
      endTime: f.endTime || '',
      location: f.location || '',
      description: f.description || '',
      allDay: false,
    };
    const insertOnly = { systemKey: flightKey(f), createdBy: null, invitees: [], rsvps: [] };
    const res = await Event.updateOne(
      { systemKey: flightKey(f) },
      overwrite ? { $set: fields, $setOnInsert: insertOnly } : { $setOnInsert: { ...fields, ...insertOnly } },
      { upsert: true },
    );
    if (res.upsertedCount || res.modifiedCount) counts.flights += 1;
  }

  return counts;
};

module.exports = { importTripData, validateTripData };
