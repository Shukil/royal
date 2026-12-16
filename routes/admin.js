const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Family = require('../models/Family');
const Event = require('../models/Event');
const EventComment = require('../models/EventComment');
const Task = require('../models/Task');
const PortDay = require('../models/PortDay');
const PushSubscription = require('../models/PushSubscription');
const TripMember = require('../models/TripMember');
const auth = require('../middleware/auth');
const { loadAdmin, requireAdmin, requireSiteAdmin, requireTripAdmin, TRIP_ADMIN_ONLY } = require('../middleware/admin');
const { UNASSIGNED } = require('../utils/cabins');
const { loadFamilies, familyExists, isSiteAdmin, isTripAdmin, isAdminUser } = require('../utils/families');
const { tripUsers, updateMember, materialize, fileMode, newInviteCode } = require('../utils/members');
const Trip = require('../models/Trip');
const currentTrip = require('../utils/currentTrip');
const { backAlertsOn, setBackAlerts } = require('../utils/eventReminders');
const { exportSheets } = require('../utils/tripExport');
const router = express.Router();

// דף ניהול המשפחות של הטיול הנוכחי: מי בכל משפחה, מי באיזה חדר, ומי מנהל. רק למנהלים.
// מנהל הטיול (ומנהל אתר) מנהל הכול בטיול. מנהל משפחה רואה את כל המשפחות, אבל משנה (שם, חדר) ומוחק
// רק את בני המשפחה שלו. הוספה ומחיקה של משפחות, העברה בין משפחות ומינוי מנהלים - רק מנהלי הטיול.
// רואים ומשנים רק חברים של הטיול הנוכחי (utils/members.js), ואת המשפחות שלו (utils/tripScope.js)
router.use(auth, loadAdmin, requireAdmin);

const MAX_LABEL = 60;
const MAX_NAME = 40;
const CABIN_RE = /^\d{3,6}$/;
const USER_FIELDS = 'firstName lastName email emailVerified cabinNumber family isAdmin createdAt';

const userRow = (u) => ({
  id: String(u._id),
  firstName: u.firstName,
  lastName: u.lastName,
  email: u.email,
  cabinNumber: u.cabinNumber && u.cabinNumber !== UNASSIGNED ? u.cabinNumber : '',
  family: u.family || null,
  // מנהל אתר (ADMIN_EMAILS) הוא תמיד מנהל, ואי אפשר לבטל אותו מכאן
  siteAdmin: isSiteAdmin(u),
  // מנהל הטיול: מזמין אנשים ומנהל את כל המשפחות של הטיול
  tripAdmin: isTripAdmin(u),
  isAdmin: isAdminUser(u),
});

// חבר בטיול הנוכחי לפי מזהה, עם הפרטים שלו בטיול, או null
const findMember = async (id) => (mongoose.Types.ObjectId.isValid(id) ? (await tripUsers({ _id: id }, { select: USER_FIELDS }))[0] || null : null);

// מי רואה ומחליף את קוד ההזמנה של משפחה: מנהל הטיול לכל משפחה, ומנהל משפחה לשלו
const canInvite = (req, key) => Boolean(req) && (req.isTripAdmin || (Boolean(req.me?.isAdmin) && req.me.family === key));

const overview = async (req = null) => {
  const [families, users] = await Promise.all([
    Family.find().sort({ createdAt: 1 }).lean(),
    tripUsers({}, { select: USER_FIELDS, sort: { firstName: 1, lastName: 1 } }),
  ]);
  return {
    families: families.map((f) => ({
      key: f.key,
      label: f.label,
      // קוד ההזמנה של המשפחה, רק למי שמותר לו לשלוח אותו
      ...(canInvite(req, f.key) ? { inviteCode: f.inviteCode || null } : {}),
    })),
    users: users.map(userRow),
  };
};

const cleanLabel = (value) => String(value || '').trim().replace(/\s+/g, ' ');
const labelError = async (label, exceptKey = null) => {
  if (label.length < 2) return 'יש לכתוב שם למשפחה';
  if (label.length > MAX_LABEL) return `שם המשפחה יכול להכיל עד ${MAX_LABEL} תווים`;
  const taken = await Family.findOne({ label, ...(exceptKey ? { key: { $ne: exceptKey } } : {}) }).lean();
  return taken ? 'כבר קיימת משפחה בשם הזה' : null;
};

// כל המשפחות וכל המשתמשים
router.get('/families', async (req, res) => {
  res.json({
    ...(await overview(req)),
    me: String(req.me._id),
    siteAdmin: req.isSiteAdmin,
    // מנהל הטיול: רואה את הכפתורים של כל המשפחות (האתר מציג לפי זה)
    tripAdmin: req.isTripAdmin,
    // אפשר למנות מנהלי טיול רק כשיש טיולים במסד
    tripAdmins: !fileMode(),
    myFamily: req.me.family || null,
    // המתג של התזכורות לחזור לספינה מוצג רק למנהלי האתר
    ...(req.isSiteAdmin ? { backAlerts: await backAlertsOn() } : {}),
  });
});

// ייצוא הטיול לאקסל: משתתפים, משפחות, לו״ז ומשימות. רק מנהלי הטיול. האתר בונה את הקובץ (src/xlsx.js)
router.get('/export', requireTripAdmin, async (req, res) => {
  const trip = currentTrip.get();
  const [families, users, tasks] = await Promise.all([
    Family.find().sort({ createdAt: 1 }).lean(),
    tripUsers({}, { select: USER_FIELDS, sort: { firstName: 1, lastName: 1 } }),
    Task.find().sort({ due: 1, createdAt: 1 }).lean(),
  ]);
  const people = users.map((u) => ({ ...u, siteAdmin: isSiteAdmin(u), tripAdmin: isTripAdmin(u), isAdmin: isAdminUser(u) }));
  res.json({
    trip: { name: trip?.name || '', start: trip?.days?.[0]?.date || '' },
    sheets: exportSheets({ users: people, families, days: trip?.days || [], tasks }),
  });
});

// כיבוי והדלקה של התזכורות לחזור לספינה ושל ההתראות על מי שמאחר (utils/eventReminders.js). רק מנהלי האתר
router.put('/back-alerts', requireSiteAdmin, async (req, res) => {
  if (typeof req.body?.on !== 'boolean') return res.status(400).json({ message: 'הנתונים שנשלחו אינם תקינים' });
  await setBackAlerts(req.body.on, req.me._id);
  res.json({ on: await backAlertsOn() });
});

// משפחה חדשה
router.post('/families', requireTripAdmin, async (req, res) => {
  const label = cleanLabel(req.body.label);
  const invalid = await labelError(label);
  if (invalid) return res.status(400).json({ message: invalid });

  await Family.create({ key: `f-${crypto.randomBytes(4).toString('hex')}`, label });
  await loadFamilies();
  res.status(201).json(await overview(req));
});

// שינוי שם של משפחה
router.put('/families/:key', requireTripAdmin, async (req, res) => {
  const label = cleanLabel(req.body.label);
  const invalid = await labelError(label, req.params.key);
  if (invalid) return res.status(400).json({ message: invalid });

  const family = await Family.findOneAndUpdate({ key: req.params.key }, { label });
  if (!family) return res.status(404).json({ message: 'המשפחה לא נמצאה' });
  await loadFamilies();
  res.json(await overview(req));
});

// קישור הזמנה למשפחה: קוד חדש (גם במקום קוד קודם, שמפסיק לעבוד). מי שנרשם או מצטרף איתו נכנס
// ישר למשפחה. מנהל הטיול לכל משפחה, ומנהל משפחה לשלו. בלי טיול במסד אין קישורים למשפחות
router.post('/families/:key/invite', async (req, res) => {
  if (fileMode()) return res.status(400).json({ message: 'קישור למשפחה עובד רק אחרי שהטיול נשמר במסד' });
  const { key } = req.params;
  if (!canInvite(req, key)) return res.status(403).json({ message: 'רק מנהלי הטיול ומנהלי המשפחה יכולים לשלוח קישור למשפחה' });
  if (!(await Family.exists({ key }))) return res.status(404).json({ message: 'המשפחה לא נמצאה' });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = newInviteCode();
    // קוד שכבר שייך לטיול לא מתאים, כדי שכל קוד יוביל למקום אחד
    if (await Trip.exists({ inviteCode: code })) continue;
    try {
      await Family.updateOne({ key }, { $set: { inviteCode: code } });
      return res.json({ key, inviteCode: code });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  return res.status(500).json({ message: 'לא הצלחנו ליצור קישור. אפשר לנסות שוב.' });
});

// מחיקת משפחה: רק אם אין בה אף אחד ואין לה אירועים בלו"ז (למשל הטיסה של המשפחה)
router.delete('/families/:key', requireTripAdmin, async (req, res) => {
  const { key } = req.params;
  if (!(await Family.exists({ key }))) return res.status(404).json({ message: 'המשפחה לא נמצאה' });
  if ((await tripUsers({ family: key }, { select: '_id' })).length) {
    return res.status(400).json({ message: 'אפשר למחוק רק משפחה ריקה. קודם מעבירים את בני המשפחה למשפחה אחרת.' });
  }
  if (await Event.exists({ family: key })) {
    return res.status(400).json({ message: 'למשפחה יש אירועים בלו״ז (למשל טיסה), ולכן אי אפשר למחוק אותה.' });
  }
  await Family.deleteOne({ key });
  await loadFamilies();
  res.json(await overview(req));
});

// עדכון של חבר בטיול: שם, חדר, משפחה, מנהל משפחה ומנהל טיול. שולחים רק את השדות שמשתנים.
// השם שייך לחשבון (משותף לכל הטיולים), וכל השאר הם הפרטים שלו בטיול הנוכחי
router.patch('/users/:id', async (req, res) => {
  const user = await findMember(req.params.id);
  if (!user) return res.status(404).json({ message: 'המשתמש לא נמצא' });
  const wasAdmin = isAdminUser(user);
  const names = {};
  const trip = {};

  // מנהל משפחה: רק בני המשפחה שלו, ובלי לשנות משפחה או מנהלים
  if (!req.isTripAdmin) {
    if (!req.me.family || user.family !== req.me.family) {
      return res.status(403).json({ message: 'אפשר לעדכן רק את בני המשפחה שלך' });
    }
    if ('family' in req.body || 'isAdmin' in req.body || 'tripAdmin' in req.body) return res.status(403).json(TRIP_ADMIN_ONLY);
  }

  // תיקון שם (למשל טעות בהרשמה). השם לא משפיע על החדר או על המשפחה, שנשמרים בנפרד
  for (const field of ['firstName', 'lastName']) {
    if (!(field in req.body)) continue;
    const value = String(req.body[field] ?? '').trim().replace(/\s+/g, ' ');
    if (!value) return res.status(400).json({ message: 'יש למלא שם פרטי ושם משפחה' });
    if (value.length > MAX_NAME) return res.status(400).json({ message: `השם יכול להכיל עד ${MAX_NAME} תווים` });
    names[field] = value;
  }

  if ('cabinNumber' in req.body) {
    const cabin = String(req.body.cabinNumber ?? '').trim();
    if (cabin && !CABIN_RE.test(cabin)) return res.status(400).json({ message: 'מספר החדר צריך להכיל 3–6 ספרות' });
    trip.cabinNumber = cabin || UNASSIGNED;
  }

  let family = user.family || null;
  if ('family' in req.body) {
    family = req.body.family || null;
    if (family && !familyExists(family)) return res.status(400).json({ message: 'המשפחה לא נמצאה' });
    trip.family = family;
    // מנהל משפחה שייך למשפחה; מי שיצא מכל המשפחות כבר לא מנהל משפחה
    if (!family) trip.isAdmin = false;
  }

  if ('isAdmin' in req.body) {
    const isAdmin = Boolean(req.body.isAdmin);
    if (isAdmin && !family) return res.status(400).json({ message: 'מנהל משפחה צריך להיות משויך למשפחה' });
    trip.isAdmin = isAdmin;
  }

  if ('tripAdmin' in req.body) {
    if (fileMode()) return res.status(400).json({ message: 'אפשר למנות מנהלי טיול רק אחרי שהטיול עבר למסד' });
    trip.role = req.body.tripAdmin ? 'admin' : 'member';
  }

  const after = { ...user, ...names, ...trip, tripAdmin: 'role' in trip ? trip.role === 'admin' : user.tripAdmin };
  // אי אפשר להוריד את עצמך מהמנהלים (כדי לא לאבד בטעות את הגישה לדף)
  if (String(user._id) === String(req.me._id) && wasAdmin && !isAdminUser(after)) {
    return res.status(400).json({ message: 'אי אפשר להסיר את עצמך מהמנהלים. מנהל אחר יכול לעשות את זה.' });
  }
  if (String(user._id) === String(req.me._id) && user.tripAdmin && trip.role === 'member' && !isSiteAdmin(user)) {
    return res.status(400).json({ message: 'אי אפשר להסיר את עצמך ממנהלי הטיול. מנהל אחר יכול לעשות את זה.' });
  }

  if (Object.keys(names).length) await User.updateOne({ _id: user._id }, { $set: names }, { runValidators: true });
  if (Object.keys(trip).length) await updateMember(user._id, { $set: trip }, '_id');
  res.json({ user: userRow(after) });
});

// מחיקת משתמש מהטיול (למשל מי שנרשם בטעות). בטיול נמחקים האירועים שהוא יצר, המשימות שהוקצו רק לו,
// והוא יוצא מרשימות המוזמנים ואישורי ההגעה. תגובות שכתב נשארות בשם "משתמש שנמחק".
// מי שחבר גם בטיולים אחרים רק יוצא מהטיול הזה. מי שזה היה הטיול היחיד שלו נמחק מהאתר לגמרי
// (עם ההרשמה שלו להתראות). אי אפשר למחוק את עצמך או מנהל אתר (ADMIN_EMAILS)
router.delete('/users/:id', async (req, res) => {
  const user = await findMember(req.params.id);
  if (!user) return res.status(404).json({ message: 'המשתמש לא נמצא' });
  if (String(user._id) === String(req.me._id)) return res.status(400).json({ message: 'אי אפשר למחוק את עצמך' });
  if (isSiteAdmin(user)) return res.status(400).json({ message: 'אי אפשר למחוק מנהל אתר' });
  // מנהל משפחה מוחק רק בני משפחה שלו, ולא מנהלים אחרים
  if (!req.isTripAdmin) {
    if (!req.me.family || user.family !== req.me.family) {
      return res.status(403).json({ message: 'אפשר למחוק רק את בני המשפחה שלך' });
    }
    if (isAdminUser(user)) return res.status(403).json({ message: 'רק מנהלי הטיול יכולים למחוק מנהל' });
  }

  // הנתונים של הטיול הזה בלבד (השאילתות מסוננות לטיול, utils/tripScope.js)
  const id = user._id;
  const ownEvents = await Event.find({ createdBy: id, systemKey: { $exists: false } }).select('_id').lean();
  const ownEventIds = ownEvents.map((e) => e._id);
  await Promise.all([
    EventComment.deleteMany({ event: { $in: ownEventIds } }),
    Event.deleteMany({ _id: { $in: ownEventIds } }),
    Event.updateMany({}, { $pull: { invitees: id, rsvps: { user: id } } }),
    Task.deleteMany({ assignee: id }),
    PortDay.updateMany({}, { $pull: { aboard: { user: id } } }),
  ]);

  if (!fileMode()) {
    await materialize(id);
    const others = await TripMember.countDocuments({ user: id, trip: { $ne: currentTrip.id() }, removedAt: null });
    if (others) {
      await TripMember.updateOne({ user: id, trip: currentTrip.id() }, { $set: { removedAt: new Date() } });
      return res.json({ ok: true, removedFromTrip: true });
    }
    await TripMember.deleteMany({ user: id });
  }
  await PushSubscription.deleteMany({ user: id });
  await User.deleteOne({ _id: id });
  res.json({ ok: true });
});

module.exports = router;
