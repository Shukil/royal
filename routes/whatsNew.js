const express = require('express');
const mongoose = require('mongoose');
const PlanItem = require('../models/PlanItem');
const Event = require('../models/Event');
const Poll = require('../models/Poll');
const Task = require('../models/Task');
const JournalPhoto = require('../models/JournalPhoto');
const auth = require('../middleware/auth');
const router = express.Router();

// "מה חדש מאז הביקור הקודם": מה אחרים הוסיפו לטיול מאז זמן מסוים (האתר שומר מתי סימנו "ראיתי").
// רק מה שהמשתמש רואה בכל מקרה (אירועים וסקרים לפי מי שהוזמן), ובלי מה שהוא עצמו הוסיף
const DAY = 24 * 60 * 60 * 1000;
const MAX_DAYS = 14; // לא מחפשים יותר אחורה מזה, גם אם מזמן לא סימנו "ראיתי"
const SHOW = 3; // כמה שמות מראים מכל סוג

router.use(auth);

// הזמן שממנו מחפשים: לא בעתיד, ולא יותר מ-14 יום אחורה. null אם הערך לא תקין
const readSince = (value, now = Date.now()) => {
  const time = Date.parse(String(value || ''));
  if (Number.isNaN(time) || time > now) return null;
  return new Date(Math.max(time, now - MAX_DAYS * DAY));
};

const fullName = (u) => `${u.firstName} ${u.lastName}`;

// פריט בתוכנית אין לו זמן יצירה בשדה נפרד, אבל המזהה של mongo כולל אותו
const idAfter = (since) => ({ $gt: mongoose.Types.ObjectId.createFromTime(Math.floor(since.getTime() / 1000)) });

// כמה חדשים יש, והשמות של האחרונים שבהם
const pack = async (Model, filter, toTitle) => {
  const [count, latest] = await Promise.all([
    Model.countDocuments(filter),
    Model.find(filter).sort({ _id: -1 }).limit(SHOW).lean(),
  ]);
  return { count, latest: latest.map(toTitle) };
};

router.get('/', async (req, res) => {
  const since = readSince(req.query.since);
  if (!since) return res.status(400).json({ message: 'חסר הזמן של הביקור הקודם' });
  const me = req.user;
  const family = me.family || null;
  const notMine = { $nin: [null, me._id] }; // גם בלי הקבועים של הטיול (createdBy ריק)

  const eventsSeen = [{ type: 'all' }, { type: 'custom', invitees: me._id }];
  if (family) eventsSeen.push({ type: 'family', family });
  const pollsSeen = [{ audience: 'all' }];
  if (family) pollsSeen.push({ audience: 'family', family });

  const [plan, events, polls, tasks, photos] = await Promise.all([
    pack(PlanItem, { _id: idAfter(since), createdBy: { $ne: fullName(me) } }, (i) => ({ title: i.title, date: i.date })),
    pack(Event, { createdAt: { $gt: since }, createdBy: notMine, $or: eventsSeen }, (e) => ({ title: e.title, date: e.date })),
    pack(Poll, { createdAt: { $gt: since }, createdBy: notMine, $or: pollsSeen }, (p) => ({ title: p.question })),
    pack(Task, { createdAt: { $gt: since }, createdBy: notMine }, (t) => ({ title: t.title, date: t.due })),
    pack(JournalPhoto, { createdAt: { $gt: since }, user: { $ne: me._id } }, (p) => ({ title: p.caption, date: p.date })),
  ]);

  res.json({ since: since.toISOString(), plan, events, polls, tasks, photos });
});

module.exports = router;
module.exports.readSince = readSince;
