const express = require('express');
const mongoose = require('mongoose');
const PlanItem = require('../models/PlanItem');
const User = require('../models/User');
const { tripUsers } = require('../utils/members');
const auth = require('../middleware/auth');
const trip = require('../utils/trip');
const { notify } = require('../utils/push');
const { planChange, shortDate } = require('../utils/planChange');
const router = express.Router();

const MAX_TITLE = 120;
const MAX_WHO = 80;
const MAX_NOTE = 500;
const MAX_LINK = 300;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const NOT_FOUND = { message: 'הפריט לא נמצא' };

// names: מזהה -> שם מלא, למי שלחץ "אני מצטרף". me: המשתמש המחובר (joined = האם הוא בפנים)
const toItem = (i, names = new Map(), me = null) => ({
  id: String(i._id),
  date: i.date,
  start: i.start,
  end: i.end,
  title: i.title,
  who: i.who,
  booked: i.booked,
  note: i.note,
  link: i.link,
  joiners: (i.joiners || []).map(String).filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id) })),
  joined: Boolean(me) && (i.joiners || []).some((id) => String(id) === String(me._id)),
  createdBy: i.createdBy,
  updatedBy: i.updatedBy,
  updatedAt: i.updatedAt,
});

router.use(auth);

router.use((req, res, next) => {
  const me = req.user;
  req.myName = `${me.firstName} ${me.lastName}`;
  next();
});

router.param('date', (req, res, next, date) => {
  if (!trip.PLAN_DAYS.includes(date)) return res.status(404).json({ message: 'אין תוכנית ליום הזה' });
  next();
});

// בדיקת השדות. מחזיר { fields } או { error }
const readFields = (body) => {
  const fields = {
    start: String(body.start || ''),
    end: String(body.end || ''),
    title: String(body.title || '').trim(),
    who: String(body.who || '').trim(),
    booked: Boolean(body.booked),
    note: String(body.note || '').trim(),
    link: String(body.link || '').trim(),
  };
  if (!fields.title) return { error: 'יש לכתוב מה עושים' };
  if (!TIME_RE.test(fields.start)) return { error: 'יש לבחור שעת התחלה' };
  if (fields.end && !TIME_RE.test(fields.end)) return { error: 'שעת הסיום אינה תקינה' };
  if (fields.end && fields.end <= fields.start) return { error: 'שעת הסיום צריכה להיות אחרי שעת ההתחלה' };
  if (fields.title.length > MAX_TITLE || fields.who.length > MAX_WHO || fields.note.length > MAX_NOTE) {
    return { error: 'אחד השדות ארוך מדי' };
  }
  if (fields.link && (fields.link.length > MAX_LINK || !/^https?:\/\//.test(fields.link))) {
    return { error: 'הקישור צריך להתחיל ב-https://' };
  }
  return { fields };
};

// השמות של כל מי שהצטרף לפריטים (משתמש שנמחק פשוט לא מופיע)
const namesFor = async (items) => {
  const ids = [...new Set(items.flatMap((i) => (i.joiners || []).map(String)))];
  if (!ids.length) return new Map();
  const users = await User.find({ _id: { $in: ids } }).select('firstName lastName').sort({ firstName: 1 }).lean();
  return new Map(users.map((u) => [String(u._id), `${u.firstName} ${u.lastName}`]));
};

const toItems = async (items, me) => {
  const names = await namesFor(items);
  return items.map((i) => toItem(i, names, me));
};

const dayItems = async (date, me) =>
  toItems(await PlanItem.find({ date }).sort({ start: 1, end: 1 }).lean(), me);

// כל הפריטים בכל הימים (לסקירה ולחיפוש)
router.get('/', async (req, res) => {
  const items = await PlanItem.find().sort({ date: 1, start: 1 }).lean();
  res.json({ days: trip.PLAN_DAYS, items: await toItems(items, req.user) });
});

router.get('/:date', async (req, res) => {
  res.json({ items: await dayItems(req.params.date, req.user) });
});

router.post('/:date', async (req, res) => {
  const { fields, error } = readFields(req.body);
  if (error) return res.status(400).json({ message: error });
  await PlanItem.create({ ...fields, date: req.params.date, createdBy: req.myName, updatedBy: req.myName });
  res.status(201).json({ items: await dayItems(req.params.date, req.user) });
});

// התוכנית משותפת, אז כל אחד יכול לעדכן ולמחוק (ורואים מי עדכן אחרון)
router.put('/:date/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json(NOT_FOUND);
  const { fields, error } = readFields(req.body);
  if (error) return res.status(400).json({ message: error });
  const item = await PlanItem.findOneAndUpdate(
    { _id: req.params.id, date: req.params.date },
    { ...fields, updatedBy: req.myName, updatedAt: new Date() },
  );
  if (!item) return res.status(404).json(NOT_FOUND);
  res.json({ items: await dayItems(req.params.date, req.user) });

  // התראה למי שהצטרף לפריט, כשהשעה או הפרטים השתנו (utils/planChange.js). מי שעדכן לא מקבל
  const change = planChange(item, fields);
  if (change && item.joiners?.length) {
    notify({
      to: item.joiners,
      except: req.user._id,
      title: `📋 שינוי בתוכנית ${shortDate(item.date)}: ${fields.title}`,
      body: `${change} · עדכן/ה: ${req.user.firstName}`,
      url: `/plan?day=${item.date}`,
    });
  }
});

// "אני מצטרף" / "לא מצטרף". withFamily: גם כל בני המשפחה הרשומים באתר
router.put('/:date/:id/join', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json(NOT_FOUND);
  if (typeof req.body.join !== 'boolean') return res.status(400).json({ message: 'הבקשה אינה תקינה' });
  const me = req.user;
  let ids = [me._id];
  if (req.body.withFamily && me.family) {
    ids = (await tripUsers({ family: me.family }, { select: '_id' })).map((u) => u._id);
  }
  const change = req.body.join ? { $addToSet: { joiners: { $each: ids } } } : { $pull: { joiners: { $in: ids } } };
  const item = await PlanItem.findOneAndUpdate({ _id: req.params.id, date: req.params.date }, change);
  if (!item) return res.status(404).json(NOT_FOUND);
  res.json({ items: await dayItems(req.params.date, me) });
});

router.delete('/:date/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json(NOT_FOUND);
  const item = await PlanItem.findOneAndDelete({ _id: req.params.id, date: req.params.date });
  res.json({ items: await dayItems(req.params.date, req.user) });

  // מי שהצטרף לפריט שנמחק מקבל התראה
  if (item?.joiners?.length) {
    notify({
      to: item.joiners,
      except: req.user._id,
      title: `📋 ירד מהתוכנית ${shortDate(item.date)}: ${item.title}`,
      body: `${item.start} · מחק/ה: ${req.user.firstName}`,
      url: `/plan?day=${item.date}`,
    });
  }
});

module.exports = router;
