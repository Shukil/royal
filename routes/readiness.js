const express = require('express');
const { tripUsers, updateMember } = require('../utils/members');
const Cabin = require('../models/Cabin');
const Family = require('../models/Family');
const PushSubscription = require('../models/PushSubscription');
const auth = require('../middleware/auth');
const { loadAdmin, requireAdmin } = require('../middleware/admin');
const { UNASSIGNED } = require('../utils/cabins');
const { familyLabel } = require('../utils/families');
const currentTrip = require('../utils/currentTrip');
const { needsPassport, neededMonth, passportStatus } = require('../utils/passport');

// "מי מוכן לטיול": לפני אוגוסט המנהלים רואים מי נרשם, מי הפעיל התראות, מי התקין את האתר כאפליקציה,
// מי שמר את הכול להפלגה ("להתכונן להפלגה") ומי בחר "השאר אותי מחובר", כדי להזכיר למי שעוד לא סיים.
// report: האתר של כל משתמש מדווח על עצמו (cruise-frontend/src/readiness.js). admin: הרשימה, למנהלים בלבד
const PREP_RESULTS = ['full', 'mostly', 'partial'];

const report = express.Router();
report.use(auth);

report.put('/', async (req, res) => {
  const body = req.body || {};
  const readiness = {
    installed: body.installed === true,
    longLogin: Boolean(req.remember),
    seenAt: new Date(),
  };
  // מתי לחצו "להתכונן להפלגה": תאריך אמיתי, לא בעתיד ולא לפני שנה
  const prepAt = typeof body.prepAt === 'number' ? new Date(body.prepAt) : null;
  const yearAgo = Date.now() - 366 * 24 * 60 * 60 * 1000;
  if (prepAt && !Number.isNaN(prepAt.getTime()) && prepAt.getTime() <= Date.now() + 60 * 1000 && prepAt.getTime() > yearAgo) {
    readiness.prepAt = prepAt;
    if (PREP_RESULTS.includes(body.prepResult)) readiness.prepResult = body.prepResult;
  }
  // לכל טיול בנפרד (ההכנה להפלגה שונה מההכנה לטיול אחר)
  await updateMember(req.user._id, { $set: { readiness } }, '_id');
  res.status(204).end();
});

const admin = express.Router();
admin.use(auth, loadAdmin, requireAdmin);

const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

admin.get('/', async (req, res) => {
  const [users, families, cabins, pushCounts] = await Promise.all([
    tripUsers({}, { select: 'firstName lastName family cabinNumber readiness passportExpiry', sort: { firstName: 1, lastName: 1 } }),
    Family.find().select('key label').sort({ createdAt: 1 }).lean(),
    Cabin.find().select('number firstNames').sort({ number: 1 }).lean(),
    PushSubscription.aggregate([{ $group: { _id: '$user', count: { $sum: 1 } } }]),
  ]);
  const trip = currentTrip.get();
  const devices = new Map(pushCounts.map((p) => [String(p._id), p.count]));

  const person = (u) => {
    const r = u.readiness || {};
    const cabin = u.cabinNumber && u.cabinNumber !== UNASSIGNED ? u.cabinNumber : '';
    return {
      id: String(u._id),
      name: `${u.firstName} ${u.lastName}`,
      cabin,
      pushDevices: devices.get(String(u._id)) || 0,
      installed: r.installed === true,
      prepAt: r.prepAt || null,
      prepResult: r.prepResult || null,
      longLogin: r.longLogin === true,
      seenAt: r.seenAt || null,
      // רק החודש שבו הדרכון פג, ומה זה אומר לטיול הזה (utils/passport.js)
      passportExpiry: u.passportExpiry || null,
      passport: passportStatus(u.passportExpiry, trip),
    };
  };

  const rows = users.map((u) => ({ family: u.family || null, ...person(u) }));
  const groups = families.map((f) => ({
    key: f.key,
    label: familyLabel(f.key) || f.label,
    people: rows.filter((r) => r.family === f.key),
  }));
  const loose = rows.filter((r) => !r.family || !families.some((f) => f.key === r.family));
  if (loose.length) groups.push({ key: null, label: 'בלי משפחה', people: loose });

  // מי שמופיע ברשימת החדרים (המסד) ועוד לא נרשם: שם פרטי בחדר שאף משתמש בחדר הזה לא נושא
  const notRegistered = cabins
    .map((c) => ({
      cabin: c.number,
      names: (c.firstNames || []).filter((name) => !users.some((u) => u.cabinNumber === c.number && sameName(u.firstName, name))),
    }))
    .filter((c) => c.names.length);

  const count = (fn) => rows.filter(fn).length;
  res.json({
    families: groups.map((g) => ({ ...g, people: g.people.map(({ family, ...p }) => p) })),
    notRegistered,
    passport: { needed: needsPassport(trip), neededMonth: neededMonth(trip) },
    totals: {
      people: rows.length,
      push: count((r) => r.pushDevices > 0),
      installed: count((r) => r.installed),
      prepared: count((r) => r.prepResult === 'full' || r.prepResult === 'mostly'),
      longLogin: count((r) => r.longLogin),
      passportOk: count((r) => r.passport === 'ok'),
      passportRenew: count((r) => r.passport === 'renew'),
    },
  });
});

module.exports = { report, admin };
