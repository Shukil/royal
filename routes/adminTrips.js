const express = require('express');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const auth = require('../middleware/auth');
const { loadAdmin, requireSiteAdmin } = require('../middleware/admin');
const currentTrip = require('../utils/currentTrip');
const { normalizeTripInput, makeSlug } = require('../utils/tripInput');
const { addMember, newInviteCode, membershipsOf } = require('../utils/members');
const router = express.Router();

// ניהול הטיולים: יצירה ועריכה של טיול (שם, סוג, תאריכים וימים) בלי לגעת בקוד.
// כל מי שמחובר יכול לפתוח טיול חדש, ונעשה מנהל הטיול; הטיול מקבל קוד הזמנה משלו ("הטיולים שלי").
// מנהל טיול רואה ועורך רק את הטיולים שהוא מנהל. מנהל אתר (ADMIN_EMAILS) רואה ועורך את כולם,
// ורק הוא עורך את ההפלגה (הטיול שמוצג באתר, primary). על טיול שאינו שלו עונים "לא נמצא".
// הבדיקה של מה שנשלח נמצאת ב-utils/tripInput.js
router.use(auth, loadAdmin);

// כמה טיולים אדם אחד יכול לפתוח (חוץ ממנהלי האתר), כדי שחשבון אחד לא ימלא את המסד
const MAX_TRIPS_PER_USER = 20;

// הטיולים שהמשתמש מנהל (חבר בהם בתפקיד מנהל הטיול)
const managedIds = async (req) => {
  const memberships = await membershipsOf(req.account || req.user);
  return {
    joined: new Set(memberships.map((m) => String(m.trip._id))),
    managed: new Set(memberships.filter((m) => m.member?.role === 'admin').map((m) => String(m.trip._id))),
  };
};

const canManage = async (req, trip) => req.isSiteAdmin || (await managedIds(req)).managed.has(String(trip._id));

const summary = (t, mine = new Set()) => ({
  id: String(t._id),
  slug: t.slug,
  name: t.name,
  kind: t.kind,
  ship: t.ship || '',
  primary: Boolean(t.primary),
  start: t.days?.[0]?.date || null,
  end: t.days?.at(-1)?.date || null,
  dayCount: t.days?.length || 0,
  // האם מנהל האתר עצמו חבר בטיול (אם לא, אפשר להצטרף אליו מכאן)
  joined: mine.has(String(t._id)),
  updatedAt: t.updatedAt ? new Date(t.updatedAt).toISOString() : null,
});

const full = (t) => ({
  ...summary(t),
  days: t.days || [],
  emergency: { lines: t.emergency?.lines || [], note: t.emergency?.note || '' },
  off: t.off || [],
});

const sendErrors = (res, errors) => res.status(400).json({ message: errors[0], errors });

const findTrip = async (id) => (mongoose.isValidObjectId(id) ? Trip.findById(id).lean() : null);

// הטיולים שאפשר לנהל (למנהל אתר כולם): הטיול שמוצג באתר קודם, ואחריו לפי התאריכים.
// editable: האם מותר לערוך אותו (את ההפלגה רק מנהל אתר)
router.get('/', async (req, res) => {
  const { joined, managed } = await managedIds(req);
  const trips = await Trip.find(req.isSiteAdmin ? {} : { _id: { $in: [...managed] } }).lean();
  const list = trips.map((t) => ({ ...summary(t, joined), editable: req.isSiteAdmin || !t.primary })).sort((a, b) => Number(b.primary) - Number(a.primary) || String(a.start).localeCompare(String(b.start)));
  res.json({ trips: list, siteAdmin: req.isSiteAdmin, canCreate: true });
});

router.get('/:id', async (req, res) => {
  const trip = await findTrip(req.params.id);
  if (!trip || !(await canManage(req, trip))) return res.status(404).json({ message: 'הטיול לא נמצא' });
  res.json({ trip: full(trip) });
});

// טיול חדש. כל מי שמחובר יכול לפתוח טיול, עד MAX_TRIPS_PER_USER טיולים
router.post('/', async (req, res) => {
  if (!req.isSiteAdmin && await Trip.countDocuments({ createdBy: req.me._id }) >= MAX_TRIPS_PER_USER) {
    return res.status(429).json({ message: `אפשר לפתוח עד ${MAX_TRIPS_PER_USER} טיולים. אפשר לערוך טיול קיים במקום לפתוח חדש.` });
  }
  const { trip, errors } = normalizeTripInput(req.body);
  if (errors.length) return sendErrors(res, errors);
  // מזהה אקראי קצר. בהתנגשות (נדיר מאוד) מנסים עוד פעם
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const doc = await Trip.create({
        ...trip,
        slug: makeSlug(trip.kind, trip.days[0].date),
        primary: false,
        inviteCode: newInviteCode(),
        createdBy: req.me._id,
        updatedBy: req.me._id,
      });
      // מי שיצר את הטיול הוא מנהל הטיול
      await addMember(req.me._id, doc._id, { role: 'admin' });
      return res.status(201).json({ trip: full(doc.toObject()) });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  return res.status(500).json({ message: 'יצירת הטיול נכשלה. נסה שוב.' });
});

// עריכת טיול. version: מתי הטיול עודכן כשהמסך נטען, כדי לא לדרוס שינוי של מנהל אחר
router.put('/:id', async (req, res) => {
  const existing = await findTrip(req.params.id);
  if (!existing || !(await canManage(req, existing))) return res.status(404).json({ message: 'הטיול לא נמצא' });
  // ההפלגה מוצגת לכל מי שבאתר, ולכן רק מנהלי האתר עורכים אותה
  if (existing.primary && !req.isSiteAdmin) return res.status(403).json({ message: 'רק מנהלי האתר יכולים לערוך את ההפלגה' });
  const version = existing.updatedAt ? new Date(existing.updatedAt).toISOString() : null;
  if (req.body?.version && req.body.version !== version) {
    return res.status(409).json({ message: 'מישהו אחר שינה את הטיול בינתיים. כדאי לטעון את הדף מחדש ולנסות שוב.' });
  }
  const { trip, errors } = normalizeTripInput(req.body, existing);
  if (errors.length) return sendErrors(res, errors);

  const saved = await Trip.findOneAndUpdate(
    { _id: existing._id, updatedAt: existing.updatedAt },
    { $set: { name: trip.name, kind: trip.kind, ship: trip.ship, days: trip.days, emergency: trip.emergency, off: trip.off, updatedBy: req.me._id } },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!saved) return res.status(409).json({ message: 'מישהו אחר שינה את הטיול בינתיים. כדאי לטעון את הדף מחדש ולנסות שוב.' });

  // הטיול שמוצג באתר: השרת עובר אליו מיד, בלי לחכות לרענון (utils/currentTrip.js).
  // האתר מקבל אותו בפתיחה הבאה (tripSync.js)
  if (saved.primary) await currentTrip.load();
  currentTrip.forget(saved._id);
  res.json({ trip: full(saved) });
});

// מנהל אתר מצטרף לטיול כמנהל הטיול (למשל לטיול שמנהל אחר יצר), כדי לראות אותו ולהזמין אליו
router.post('/:id/join', requireSiteAdmin, async (req, res) => {
  const existing = await findTrip(req.params.id);
  if (!existing) return res.status(404).json({ message: 'הטיול לא נמצא' });
  await addMember(req.me._id, existing._id, { role: 'admin' });
  res.json({ ok: true, tripId: String(existing._id) });
});

module.exports = router;
