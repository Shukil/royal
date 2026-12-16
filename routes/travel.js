const express = require('express');
const mongoose = require('mongoose');
const Travel = require('../models/Travel');
const auth = require('../middleware/auth');
const { loadAdmin } = require('../middleware/admin');
const { familyLabel } = require('../utils/families');
const router = express.Router();

// טיסות ולינה של הטיול: כל משפחה מוסיפה את הטיסות שלה ואת המלון או הדירה לכל לילה.
// כולם בטיול רואים את כל המשפחות (כדי לדעת מי נוחת מתי ואיפה כולם ישנים). מוסיפים לבד למשפחה שלך;
// עורכים ומוחקים בני המשפחה ומי שהוסיף, ומנהלי הטיול. בלי משפחה: רק מי שהוסיף.
// הדף באתר: Travel.jsx. השורה "היום" ו"הטיסה הבאה": TravelNow.jsx. בדף לגיבוי בהדפסה: PrintBackup.jsx
router.use(auth, loadAdmin);

const MAX_PER_FAMILY = 60;
const LIMITS = { title: 80, from: 60, to: 60, address: 200, confirmation: 40, note: 300 };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const NOT_FOUND = { message: 'הפריט לא נמצא' };

const realDate = (d) => DATE_RE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const realTime = (t) => TIME_RE.test(t) && Number(t.slice(0, 2)) < 24 && Number(t.slice(3)) < 60;

const mineFor = (req, item) => (item.family ? item.family === req.me.family : String(item.createdBy) === String(req.me._id));
const canEdit = (req, item) => req.isTripAdmin || mineFor(req, item) || String(item.createdBy) === String(req.me._id);

const toItem = (req) => (t) => ({
  id: String(t._id),
  kind: t.kind,
  family: t.family || null,
  familyLabel: t.family ? familyLabel(t.family) : null,
  title: t.title,
  from: t.from || '',
  to: t.to || '',
  address: t.address || '',
  date: t.date,
  time: t.time || '',
  endDate: t.endDate || '',
  endTime: t.endTime || '',
  confirmation: t.confirmation || '',
  note: t.note || '',
  // של המשפחה שלי (או שלי, בלי משפחה): כך האתר מציג קודם את שלי, ואת "היום" ו"הבא" רק משלי
  mine: mineFor(req, t),
  canEdit: canEdit(req, t),
});

const list = async (req) => {
  const items = await Travel.find().sort({ date: 1, time: 1, createdAt: 1 }).lean();
  return { items: items.map(toItem(req)), family: req.me.family || null };
};

// הקלט מהטופס, אחרי בדיקה. מחזיר { fields } או { error }
const readFields = (body) => {
  const kind = body?.kind === 'stay' ? 'stay' : body?.kind === 'flight' ? 'flight' : null;
  if (!kind) return { error: 'יש לבחור טיסה או לינה' };
  const text = (k) => String(body[k] ?? '').trim().replace(/\s+/g, ' ');
  const fields = {
    kind,
    title: text('title'),
    from: kind === 'flight' ? text('from') : '',
    to: kind === 'flight' ? text('to') : '',
    address: kind === 'stay' ? text('address') : '',
    date: text('date'),
    time: text('time'),
    endDate: text('endDate'),
    endTime: text('endTime'),
    confirmation: text('confirmation'),
    note: String(body.note ?? '').trim(),
  };
  if (!fields.title) return { error: kind === 'flight' ? 'יש לכתוב את הטיסה (למשל: אל על LY381)' : 'יש לכתוב איפה ישנים (שם המלון או הדירה)' };
  for (const [k, max] of Object.entries(LIMITS)) {
    if (fields[k].length > max) return { error: 'אחד השדות ארוך מדי' };
  }
  if (!realDate(fields.date)) return { error: kind === 'flight' ? 'יש לבחור את תאריך הטיסה' : 'יש לבחור את תאריך הכניסה' };
  if (fields.time && !realTime(fields.time)) return { error: 'השעה אינה תקינה' };
  if (fields.endTime && !realTime(fields.endTime)) return { error: 'השעה אינה תקינה' };
  if (fields.endDate && !realDate(fields.endDate)) return { error: 'התאריך אינו תקין' };
  if (kind === 'stay') {
    if (!fields.endDate) return { error: 'יש לבחור את תאריך היציאה' };
    if (fields.endDate <= fields.date) return { error: 'תאריך היציאה צריך להיות אחרי תאריך הכניסה' };
  }
  if (kind === 'flight' && fields.endDate && fields.endDate < fields.date) return { error: 'הנחיתה לא יכולה להיות לפני ההמראה' };
  return { fields };
};

router.get('/', async (req, res) => {
  res.json(await list(req));
});

router.post('/', async (req, res) => {
  const { fields, error } = readFields(req.body);
  if (error) return res.status(400).json({ message: error });
  const family = req.me.family || null;
  const count = await Travel.countDocuments(family ? { family } : { family: null, createdBy: req.me._id });
  if (count >= MAX_PER_FAMILY) return res.status(400).json({ message: `אפשר לשמור עד ${MAX_PER_FAMILY} טיסות ולינות למשפחה` });
  await Travel.create({ ...fields, family, createdBy: req.me._id });
  res.status(201).json(await list(req));
});

const load = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  const item = await Travel.findById(req.params.id);
  if (!item) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  if (!canEdit(req, item)) {
    res.status(403).json({ message: 'רק בני המשפחה ומנהלי הטיול יכולים לשנות את זה' });
    return null;
  }
  return item;
};

router.put('/:id', async (req, res) => {
  const item = await load(req, res);
  if (!item) return undefined;
  const { fields, error } = readFields(req.body);
  if (error) return res.status(400).json({ message: error });
  Object.assign(item, fields);
  await item.save();
  res.json(await list(req));
});

router.delete('/:id', async (req, res) => {
  const item = await load(req, res);
  if (!item) return undefined;
  await item.deleteOne();
  res.json(await list(req));
});

module.exports = router;
