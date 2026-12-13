const Family = require('../models/Family');
const User = require('../models/User');
const currentTrip = require('./currentTrip');
const { normalizeName } = require('./family');
const { isSiteAdmin, tripUsers } = require('./members');

// המשפחות נשמרות במסד ומנוהלות מדף ניהול המשפחות, לכל טיול בנפרד. השמות שלהן נשמרים גם בזיכרון,
// כי כמעט כל תשובה של השרת מציגה אותם; כל שינוי בדף הניהול טוען אותם מחדש.
// גם שמות המשפחה של כל משפחה (lastNames) נשמרים בזיכרון, לשיוך של נרשמים חדשים.
// הכול לפי הטיול הנוכחי (utils/currentTrip.js): בכל בקשה המשפחות של הטיול של הבקשה
const EMPTY = { labels: {}, byLastName: new Map() };
let byTrip = new Map();

// המפתח של הטיול בזיכרון. נתונים בלי טיול (לפני המעבר, ובבדיקות) הם של "file"
const tripKey = (id) => (id ? String(id) : 'file');
const current = () => byTrip.get(tripKey(currentTrip.id())) || EMPTY;

// טוען את המשפחות של כל הטיולים (גם מתוך בקשה של טיול אחד)
const loadFamilies = async () => {
  const list = await Family.find().setOptions({ allTrips: true }).sort({ createdAt: 1 }).lean();
  const next = new Map();
  for (const f of list) {
    const key = tripKey(f.trip);
    if (!next.has(key)) next.set(key, { labels: {}, byLastName: new Map() });
    const entry = next.get(key);
    entry.labels[f.key] = f.label;
    for (const n of f.lastNames || []) entry.byLastName.set(normalizeName(n), f.key);
  }
  byTrip = next;
  return current().labels;
};

// ניחוש המשפחה לפי שם המשפחה, מהרשימה שבמסד
const familyOf = (lastName) => current().byLastName.get(normalizeName(lastName)) ?? null;

// { key: 'משפחת ...' } לפי סדר ההוספה
const familyLabels = () => current().labels;
const familyLabel = (key) => (key && current().labels[key]) || null;
const familyExists = (key) => Boolean(key && current().labels[key]);

// הקמה בהפעלת השרת: משייכים למשפחה כל משתמש שעוד אין לו את השדה (לפי שם המשפחה).
// זה רק למשתמשים מלפני שהמשפחות נוספו (הם בטיול הראשי). אחרי זה השיוך משתנה רק מדף הניהול.
// המשפחות עצמן נטענות למסד עם scripts/seed-trip-data.js
const setupFamilies = async () => {
  await loadFamilies();
  const unassigned = await User.find({ family: { $exists: false } }).select('lastName').lean();
  if (unassigned.length) {
    const primary = byTrip.get(tripKey(currentTrip.primaryTrip()._id)) || EMPTY;
    await User.bulkWrite(unassigned.map((u) => ({
      updateOne: { filter: { _id: u._id }, update: { $set: { family: primary.byLastName.get(normalizeName(u.lastName)) ?? null } } },
    })));
  }
  await loadFamilies();
};

// משפחה לנרשם חדש בטיול הנוכחי: המשפחה של מי שכבר בטיול עם אותו שם משפחה,
// ואם אין כזה - לפי שמות המשפחה שבמסד
const familyForNewUser = async (lastName) => {
  const wanted = normalizeName(lastName);
  const relatives = await tripUsers({ family: { $type: 'string' } }, { select: 'lastName family' });
  const relative = relatives.find((u) => normalizeName(u.lastName) === wanted && familyExists(u.family));
  if (relative) return relative.family;
  const guess = familyOf(lastName);
  return familyExists(guess) ? guess : null;
};

// ===== מנהלים =====
// מנהלי האתר: ADMIN_EMAILS (utils/members.js). הם מנהלים בכל טיול שהם חברים בו, ורק הם יוצרים טיולים.
// מנהל טיול (role: admin בחברות): מזמין אנשים ומנהל את המשפחות והחברים של הטיול שלו.
// מנהל משפחה (isAdmin בחברות): רואה את דפי המנהלים ומשנה רק את בני המשפחה שלו.
// user כאן הוא המשתמש עם הפרטים שלו בטיול הנוכחי (middleware/auth.js, utils/members.js)
const isTripAdmin = (user) => Boolean(user) && (isSiteAdmin(user) || Boolean(user.tripAdmin));
const isAdminUser = (user) => Boolean(user) && (isTripAdmin(user) || Boolean(user.isAdmin));

module.exports = {
  loadFamilies,
  familyLabels,
  familyLabel,
  familyExists,
  setupFamilies,
  familyForNewUser,
  isSiteAdmin,
  isTripAdmin,
  isAdminUser,
};
