const express = require('express');
const mongoose = require('mongoose');
const Trip = require('../models/Trip');
const auth = require('../middleware/auth');
const { loadAdmin, requireAdmin, requireSiteAdmin } = require('../middleware/admin');
const currentTrip = require('../utils/currentTrip');
const { normalizeTripInput, makeSlug } = require('../utils/tripInput');
const router = express.Router();

// ניהול הטיולים: יצירה ועריכה של טיול (שם, סוג, תאריכים וימים) בלי לגעת בקוד. רק למנהלי האתר (ADMIN_EMAILS).
// לאחרים עונים "לא נמצא", ומנהל משפחה מקבל "רק מנהלי האתר".
// טיול חדש לא משנה כלום באתר: האתר מציג את הטיול הראשי (primary), שהוא ההפלגה. המעבר בין טיולים,
// וההזמנה והמנהלים של כל טיול, ייכנסו בהמשך. הבדיקה של מה שנשלח נמצאת ב-utils/tripInput.js
router.use(auth, loadAdmin, requireAdmin, requireSiteAdmin);

const summary = (t) => ({
  id: String(t._id),
  slug: t.slug,
  name: t.name,
  kind: t.kind,
  ship: t.ship || '',
  primary: Boolean(t.primary),
  start: t.days?.[0]?.date || null,
  end: t.days?.at(-1)?.date || null,
  dayCount: t.days?.length || 0,
  updatedAt: t.updatedAt ? new Date(t.updatedAt).toISOString() : null,
});

const full = (t) => ({ ...summary(t), days: t.days || [] });

const sendErrors = (res, errors) => res.status(400).json({ message: errors[0], errors });

const findTrip = async (id) => (mongoose.isValidObjectId(id) ? Trip.findById(id).lean() : null);

// כל הטיולים: הטיול שמוצג באתר קודם, ואחריו לפי התאריכים
router.get('/', async (req, res) => {
  const trips = await Trip.find().lean();
  const list = trips.map(summary).sort((a, b) => Number(b.primary) - Number(a.primary) || String(a.start).localeCompare(String(b.start)));
  res.json({ trips: list });
});

router.get('/:id', async (req, res) => {
  const trip = await findTrip(req.params.id);
  if (!trip) return res.status(404).json({ message: 'הטיול לא נמצא' });
  res.json({ trip: full(trip) });
});

// טיול חדש
router.post('/', async (req, res) => {
  const { trip, errors } = normalizeTripInput(req.body);
  if (errors.length) return sendErrors(res, errors);
  // מזהה אקראי קצר. בהתנגשות (נדיר מאוד) מנסים עוד פעם
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const doc = await Trip.create({
        ...trip,
        slug: makeSlug(trip.kind, trip.days[0].date),
        primary: false,
        createdBy: req.me._id,
        updatedBy: req.me._id,
      });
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
  if (!existing) return res.status(404).json({ message: 'הטיול לא נמצא' });
  const version = existing.updatedAt ? new Date(existing.updatedAt).toISOString() : null;
  if (req.body?.version && req.body.version !== version) {
    return res.status(409).json({ message: 'מישהו אחר שינה את הטיול בינתיים. כדאי לטעון את הדף מחדש ולנסות שוב.' });
  }
  const { trip, errors } = normalizeTripInput(req.body, existing);
  if (errors.length) return sendErrors(res, errors);

  const saved = await Trip.findOneAndUpdate(
    { _id: existing._id, updatedAt: existing.updatedAt },
    { $set: { name: trip.name, kind: trip.kind, ship: trip.ship, days: trip.days, updatedBy: req.me._id } },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!saved) return res.status(409).json({ message: 'מישהו אחר שינה את הטיול בינתיים. כדאי לטעון את הדף מחדש ולנסות שוב.' });

  // הטיול שמוצג באתר: השרת עובר אליו מיד, בלי לחכות לרענון (utils/currentTrip.js).
  // האתר מקבל אותו בפתיחה הבאה (tripSync.js)
  if (saved.primary) await currentTrip.load();
  res.json({ trip: full(saved) });
});

module.exports = router;
