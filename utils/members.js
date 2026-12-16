const crypto = require('node:crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const TripMember = require('../models/TripMember');
const currentTrip = require('./currentTrip');

// מי חבר באיזה טיול (models/TripMember.js), והפרטים של כל אחד בטיול הנוכחי.
//
// "מצב קובץ": כל עוד אין טיול במסד (בבדיקות הישנות, ולפני המעבר הראשון) יש טיול אחד, כולם חברים בו,
// והפרטים (משפחה, חדר, מנהל משפחה, הרשימות האישיות) נשמרים אצל המשתמש עצמו, כמו קודם.
//
// כשיש טיול במסד, החברות בכל טיול שמורה ברשומה משלה. כל המשתמשים קיבלו רשומות בסקריפט המעבר
// (scripts/migrate-members.js, הורץ ב-13.12.2026), ומי שנרשם או מצטרף מקבל רשומה מיד.
// משתמש בלי אף רשומה לא חבר באף טיול

const UNASSIGNED = 'לא שויך';
// הפרטים של אדם בטיול. אותם שמות שדות אצל המשתמש (מצב קובץ) ובחברות
const MEMBER_KEYS = ['family', 'cabinNumber', 'isAdmin', 'personalChecklist', 'shoppingList', 'readiness'];

const DAY_MS = 24 * 60 * 60 * 1000;
// "YYYY-MM-DD" בשעון ישראל
const israelDate = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(ms);

const fileMode = () => !currentTrip.primaryTrip()._id;
const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a) === String(b);

// מנהלי האתר: רשימת מיילים במשתנה הסביבה ADMIN_EMAILS (המאגר ציבורי, אז לא בקוד).
// רק אחרי שהמייל אומת (models/User.js): בלי זה כל מי שנרשם עם המייל של מנהל היה מקבל את ההרשאות
const siteAdminEmails = () =>
  String(process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
const isSiteAdmin = (user) => Boolean(user?.email) && user.emailVerified !== false && siteAdminEmails().includes(user.email);

// המשתמש עם הפרטים שלו בטיול (משפחה, חדר, מנהל משפחה, מנהל טיול)
const overlay = (user, member) => ({
  ...user,
  family: member?.family ?? null,
  cabinNumber: member?.cabinNumber || UNASSIGNED,
  isAdmin: Boolean(member?.isAdmin),
  tripAdmin: member?.role === 'admin',
  readiness: member?.readiness,
});

// ===== הטיולים של משתמש =====

// כל החברויות הפעילות של המשתמש: [{ member, trip }] (trip מ-currentTrip.byId)
const membershipsOf = async (user) => {
  if (fileMode()) return [];
  const active = await TripMember.find({ user: user._id, removedAt: null }).lean();
  const list = await Promise.all(active.map(async (member) => ({ member, trip: await currentTrip.byId(member.trip) })));
  return list.filter((x) => x.trip);
};

// טיול שהסתיים: היום האחרון שלו עבר (בשעון ישראל)
const isArchived = (trip, today = israelDate()) => Boolean(trip?.days?.length) && trip.days.at(-1).date < today;

// הטיול שמוצג כשלא נבחר טיול: ההפלגה (הטיול הראשי) אם הוא חבר בה, אחר כך הטיול הפעיל הקרוב,
// ואם כולם הסתיימו - האחרון שהסתיים
const defaultOf = (list, today = israelDate()) => {
  if (!list.length) return null;
  const primary = list.find((x) => currentTrip.isPrimary(x.trip._id));
  if (primary) return primary;
  const byStart = [...list].sort((a, b) => a.trip.days[0].date.localeCompare(b.trip.days[0].date));
  return byStart.find((x) => !isArchived(x.trip, today)) || byStart.at(-1);
};

// איזה טיול מוצג בבקשה: הטיול שהאתר ביקש (רק אם המשתמש חבר בו), או ברירת המחדל.
// מחזיר { trip, member, list } או { error } (ביקש טיול שהוא לא חבר בו)
const resolveTrip = async (user, requested) => {
  const list = await membershipsOf(user);
  if (requested) {
    const chosen = list.find((x) => sameId(x.trip._id, requested));
    if (!chosen) return { error: true, list };
    return { ...chosen, list };
  }
  const chosen = defaultOf(list);
  return { trip: chosen?.trip || null, member: chosen?.member || null, list };
};

// ===== האנשים בטיול הנוכחי =====

// שדות של חברות (בשאילתה) מול שדות של המשתמש
const splitFilter = (filter = {}) => {
  const member = {};
  const user = {};
  for (const [key, value] of Object.entries(filter)) {
    if (MEMBER_KEYS.includes(key.split('.')[0]) || key === 'role') member[key] = value;
    else user[key] = value;
  }
  return { member, user };
};

// כל החברים בטיול הנוכחי: { userId: חברות }
const memberMap = async (memberFilter = {}) => {
  const tripId = currentTrip.id();
  const docs = await TripMember.find({ trip: tripId, removedAt: null, ...memberFilter }).lean();
  return new Map(docs.map((m) => [String(m.user), m]));
};

// במקום User.find לאנשים של הטיול: רק חברי הטיול הנוכחי, עם הפרטים שלהם בטיול.
// filter יכול לכלול שדות של המשתמש (_id, firstName, pushPrefs...) ושל החברות (family, cabinNumber...)
const tripUsers = async (filter = {}, { select = '', sort = null } = {}) => {
  if (fileMode()) {
    let query = User.find(filter);
    if (select) query = query.select(select);
    if (sort) query = query.sort(sort);
    return query.lean();
  }
  const { member, user } = splitFilter(filter);
  const members = await memberMap(member);
  if (!members.size) return [];
  const ids = [...members.keys()].map((id) => new mongoose.Types.ObjectId(id));
  const where = Object.keys(user).length ? { $and: [user, { _id: { $in: ids } }] } : { _id: { $in: ids } };
  // שדות של חברות שנבחרו לא קיימים אצל המשתמש: הם מגיעים מהחברות
  const fields = String(select).split(/\s+/).filter((f) => f && !MEMBER_KEYS.includes(f)).join(' ');
  let query = User.find(where);
  if (fields) query = query.select(fields);
  if (sort) query = query.sort(sort);
  const users = await query.lean();
  return users.map((u) => overlay(u, members.get(String(u._id))));
};

// המשפחה של כל אחד בטיול הנוכחי, למשתמשים שנטענו בדרך אחרת (למשל populate)
const withTripFamilies = async (users) => {
  if (fileMode()) return users;
  const members = await memberMap();
  return users.map((u) => (u && u._id ? { ...u, family: members.get(String(u._id))?.family ?? null } : u));
};

// ===== הפרטים של המשתמש המחובר בטיול הנוכחי =====

// השדות של המשתמש בטיול הנוכחי (למשל personalChecklist)
const myMember = async (userId, select) => {
  if (fileMode()) return User.findById(userId).select(select).lean();
  return TripMember.findOne({ trip: currentTrip.id(), user: userId, removedAt: null }).select(select).lean();
};

// עדכון של השדות של משתמש בטיול הנוכחי. מחזיר את הרשומה אחרי העדכון (עם select), או null
const updateMember = async (userId, update, select) => {
  if (fileMode()) return User.findByIdAndUpdate(userId, update, { returnDocument: 'after' }).select(select).lean();
  return TripMember.findOneAndUpdate(
    { trip: currentTrip.id(), user: userId, removedAt: null },
    update,
    { returnDocument: 'after' },
  ).select(select).lean();
};

// ===== הצטרפות לטיול =====

// מוסיף את המשתמש לטיול (או מחזיר אותו אחרי שהוסר). fields: משפחה וחדר ראשוניים
const addMember = async (userId, tripId, { role = 'member', ...fields } = {}) => {
  const existing = await TripMember.findOne({ trip: tripId, user: userId }).lean();
  if (existing && !existing.removedAt) {
    if (role === 'admin' && existing.role !== 'admin') await TripMember.updateOne({ _id: existing._id }, { $set: { role } });
    return { member: existing, added: false };
  }
  const member = await TripMember.findOneAndUpdate(
    { trip: tripId, user: userId },
    { $set: { removedAt: null, role, joinedAt: new Date(), ...fields } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  return { member, added: true };
};

// ===== קוד הזמנה =====
// קוד אקראי בלי אותיות ומספרים שקל להתבלבל ביניהם (0/o, 1/l/i)
const CODE_ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const newInviteCode = () => Array.from(crypto.randomBytes(10), (b) => CODE_ABC[b % CODE_ABC.length]).join('');
const normalizeCode = (code) => String(code || '').trim().toLowerCase();

// הקוד הישן של ההפלגה (INVITE_CODE ב-Render) ממשיך לעבוד לטיול הראשי, כדי שקישורים שכבר נשלחו יעבדו.
// ההשוואה בזמן קבוע, כדי שאי אפשר יהיה לנחש אותו אות אחרי אות
const isEnvCode = (code) => {
  const expected = normalizeCode(process.env.INVITE_CODE);
  if (!expected) return false;
  const digest = (s) => crypto.createHash('sha256').update(s).digest();
  return crypto.timingSafeEqual(digest(normalizeCode(code)), digest(expected));
};

// הקוד שמנהלים מעבירים הלאה לטיול: הקוד של הטיול, ובהפלגה (אם אין לה קוד משלה) הקוד הישן
const inviteCodeOf = (trip) => trip?.inviteCode || (!trip?._id || currentTrip.isPrimary(trip._id) ? process.env.INVITE_CODE || null : null);

// לאן הקוד מזמין: { trip, family, familyLabel }, או null. קוד של טיול מזמין לטיול (family: null),
// וקוד של משפחה (Family.inviteCode) מזמין לטיול של המשפחה ולמשפחה עצמה.
// בלי טיול במסד, הקוד הישן מזמין לטיול שמהקובץ
const inviteTarget = async (code) => {
  if (!normalizeCode(code)) return null;
  if (isEnvCode(code)) return { trip: currentTrip.primaryTrip(), family: null, familyLabel: null };
  if (fileMode()) return null;
  const Trip = require('../models/Trip');
  const doc = await Trip.findOne({ inviteCode: normalizeCode(code) }).select('_id').lean();
  if (doc) {
    const trip = await currentTrip.byId(doc._id);
    return trip ? { trip, family: null, familyLabel: null } : null;
  }
  const Family = require('../models/Family');
  const fam = await Family.findOne({ inviteCode: normalizeCode(code) }).setOptions({ allTrips: true }).select('trip key label').lean();
  if (!fam?.trip) return null;
  const trip = await currentTrip.byId(fam.trip);
  return trip ? { trip, family: fam.key, familyLabel: fam.label } : null;
};

// הטיול שהקוד מזמין אליו (של טיול או של משפחה), או null
const tripForCode = async (code) => (await inviteTarget(code))?.trip || null;

// סיכום של טיול לאתר (הטיולים שלי, ההחלפה בתפריט)
const tripSummary = (trip, member, user) => ({
  id: String(trip._id),
  name: trip.name,
  kind: trip.kind,
  start: trip.days[0]?.date || null,
  end: trip.days.at(-1)?.date || null,
  primary: currentTrip.isPrimary(trip._id),
  archived: isArchived(trip),
  admin: member?.role === 'admin' || isSiteAdmin(user),
});

module.exports = {
  UNASSIGNED,
  MEMBER_KEYS,
  isSiteAdmin,
  israelDate,
  isArchived,
  fileMode,
  membershipsOf,
  defaultOf,
  resolveTrip,
  overlay,
  tripUsers,
  withTripFamilies,
  myMember,
  updateMember,
  addMember,
  newInviteCode,
  normalizeCode,
  inviteCodeOf,
  tripForCode,
  inviteTarget,
  tripSummary,
  DAY_MS,
};
