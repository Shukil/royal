const express = require('express');
const mongoose = require('mongoose');
const Poll = require('../models/Poll');
const User = require('../models/User');
const { tripUsers } = require('../utils/members');
const auth = require('../middleware/auth');
const { loadAdmin } = require('../middleware/admin');
const { notify } = require('../utils/push');
const router = express.Router();

// סקרים מהירים: "באיזו מסעדה אוכלים הערב?". כל משתתף יכול לפתוח סקר לכולם או למשפחה שלו,
// כל אחד בוחר תשובה אחת (ואפשר להחליף), או כמה תשובות בסקר עם בחירה מרובה. כל עוד הסקר פתוח,
// כל מי שרואה אותו יכול להוסיף תשובה. מי שפתח את הסקר סוגר אותו ושולח את התוצאה
const MAX_QUESTION = 140;
const MAX_OPTION = 60;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
// עם התשובות שנוספו אחרי הפתיחה
const MAX_TOTAL_OPTIONS = 10;
// כדי שאי אפשר יהיה להציף את כולם בהתראות
const MAX_OPEN_PER_USER = 5;
// סקרים סגורים מוצגים עוד שבוע, ואחר כך יורדים מהרשימה
const SHOW_CLOSED_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;
const NOT_FOUND = { message: 'הסקר לא נמצא' };

const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a._id || a) === String(b._id || b);
const fullName = (u) => (u ? `${u.firstName} ${u.lastName}` : 'משתמש שנמחק');

const canSee = (poll, me) => poll.audience === 'all'
  || sameId(poll.createdBy, me._id)
  || (Boolean(me.family) && poll.family === me.family);
const canManage = (poll, req) => sameId(poll.createdBy, req.user._id) || req.isAdmin;

// מזהי המשתמשים שרואים את הסקר (להתראות). null = כולם
const audienceOf = async (poll) => {
  if (poll.audience === 'all') return null;
  const users = await tripUsers({ family: poll.family }, { select: '_id' });
  return [...users.map((u) => u._id), poll.createdBy];
};

// הספירה של כל תשובה, ומי בחר בה
const toPoll = (poll, req, names) => {
  const counts = poll.options.map((text, i) => {
    const voters = poll.votes.filter((v) => v.option === i);
    return { text, count: voters.length, voters: voters.map((v) => names.get(String(v.user)) || 'משתמש שנמחק') };
  });
  const mine = poll.votes.filter((v) => sameId(v.user, req.user._id)).map((v) => v.option).sort((a, b) => a - b);
  const voters = new Set(poll.votes.map((v) => String(v.user)));
  return {
    id: String(poll._id),
    question: poll.question,
    audience: poll.audience,
    by: names.get(String(poll.createdBy)) || 'משתמש שנמחק',
    createdAt: poll.createdAt,
    closedAt: poll.closedAt,
    multi: Boolean(poll.multi),
    options: counts,
    // כמה אנשים הצביעו (בבחירה מרובה אדם אחד יכול לבחור כמה תשובות)
    total: voters.size,
    myVote: mine.length ? mine[0] : null,
    myVotes: mine,
    canAdd: !poll.closedAt && poll.options.length < MAX_TOTAL_OPTIONS,
    canManage: canManage(poll, req),
  };
};

const namesFor = async (polls) => {
  const ids = new Set();
  polls.forEach((p) => {
    ids.add(String(p.createdBy));
    p.votes.forEach((v) => ids.add(String(v.user)));
  });
  const users = await User.find({ _id: { $in: [...ids] } }).select('firstName lastName').lean();
  return new Map(users.map((u) => [String(u._id), fullName(u)]));
};

const respond = async (res, poll, req, status = 200) => {
  const names = await namesFor([poll]);
  res.status(status).json({ poll: toPoll(poll, req, names) });
};

// התשובה שקיבלה הכי הרבה קולות (או תיקו), לגוף ההתראה על סגירת הסקר
const resultText = (poll) => {
  if (!poll.votes.length) return 'אף אחד לא הצביע';
  const counts = poll.options.map((_, i) => poll.votes.filter((v) => v.option === i).length);
  const top = Math.max(...counts);
  const winners = poll.options.filter((_, i) => counts[i] === top);
  const votes = top === 1 ? 'קול אחד' : `${top} קולות`;
  return winners.length === 1 ? `נבחר: ${winners[0]} (${votes})` : `תיקו: ${winners.join(' / ')} (${votes} לכל אחת)`;
};

const load = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  const poll = await Poll.findById(req.params.id);
  if (!poll || !canSee(poll, req.user)) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  return poll;
};

router.use(auth, loadAdmin);

// הסקרים שאני רואה: הפתוחים, וסקרים שנסגרו בשבוע האחרון. מהחדש לישן
router.get('/', async (req, res) => {
  const me = req.user;
  const since = new Date(Date.now() - SHOW_CLOSED_DAYS * DAY);
  const visible = [{ audience: 'all' }, { createdBy: me._id }];
  if (me.family) visible.push({ audience: 'family', family: me.family });
  const polls = await Poll.find({
    $and: [{ $or: visible }, { $or: [{ closedAt: null }, { closedAt: { $gt: since } }] }],
  }).sort({ createdAt: -1 }).limit(30).lean();
  const names = await namesFor(polls);
  res.json({ polls: polls.map((p) => toPoll(p, req, names)), limits: { MAX_QUESTION, MAX_OPTION, MIN_OPTIONS, MAX_OPTIONS, MAX_TOTAL_OPTIONS } });
});

// סקר חדש, עם התראה למי שרואה אותו
router.post('/', async (req, res) => {
  const me = req.user;
  const question = String(req.body.question || '').trim();
  const raw = Array.isArray(req.body.options) ? req.body.options : [];
  const options = raw.map((o) => String(o ?? '').trim()).filter(Boolean);
  const audience = req.body.audience === 'family' ? 'family' : 'all';
  const multi = req.body.multi === true;

  if (!question) return res.status(400).json({ message: 'יש לכתוב את השאלה' });
  if (question.length > MAX_QUESTION) return res.status(400).json({ message: `השאלה יכולה להכיל עד ${MAX_QUESTION} תווים` });
  if (options.length < MIN_OPTIONS || raw.length > MAX_OPTIONS) {
    return res.status(400).json({ message: `יש לכתוב בין ${MIN_OPTIONS} ל-${MAX_OPTIONS} תשובות` });
  }
  if (options.some((o) => o.length > MAX_OPTION)) return res.status(400).json({ message: `כל תשובה יכולה להכיל עד ${MAX_OPTION} תווים` });
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
    return res.status(400).json({ message: 'יש שתי תשובות זהות' });
  }
  if (audience === 'family' && !me.family) return res.status(400).json({ message: 'עוד לא שויכת למשפחה, אפשר לפתוח סקר לכולם' });
  const open = await Poll.countDocuments({ createdBy: me._id, closedAt: null });
  if (open >= MAX_OPEN_PER_USER) {
    return res.status(400).json({ message: `יש לך כבר ${MAX_OPEN_PER_USER} סקרים פתוחים. אפשר לסגור אחד מהם ולפתוח חדש` });
  }

  const poll = await Poll.create({
    question, options, audience, multi, family: audience === 'family' ? me.family : null, createdBy: me._id,
  });
  const to = await audienceOf(poll);
  await respond(res, poll, req, 201);

  notify({
    to,
    except: me._id,
    title: `📊 סקר מ${me.firstName}: ${question}`,
    body: `${options.join(' / ')}${multi ? ' · אפשר לבחור כמה' : ''}`,
    url: '/polls',
  });
});

// בחירה (או החלפה) של תשובה. בבחירה מרובה: מוסיף את התשובה לבחירות שלי, או מוריד אותה כש-on הוא false
router.put('/:id/vote', async (req, res) => {
  const poll = await load(req, res);
  if (!poll) return undefined;
  if (poll.closedAt) return res.status(400).json({ message: 'הסקר כבר נסגר' });
  const option = Number(req.body.option);
  if (!Number.isInteger(option) || option < 0 || option >= poll.options.length) {
    return res.status(400).json({ message: 'יש לבחור תשובה' });
  }
  const mine = (v) => sameId(v.user, req.user._id);
  if (poll.multi) {
    poll.votes = poll.votes.filter((v) => !(mine(v) && v.option === option));
    if (req.body.on !== false) poll.votes.push({ user: req.user._id, option });
  } else {
    poll.votes = poll.votes.filter((v) => !mine(v));
    poll.votes.push({ user: req.user._id, option });
  }
  await poll.save();
  return respond(res, poll, req);
});

// הוספת תשובה לסקר פתוח (כל מי שרואה אותו)
router.post('/:id/options', async (req, res) => {
  const poll = await load(req, res);
  if (!poll) return undefined;
  if (poll.closedAt) return res.status(400).json({ message: 'הסקר כבר נסגר' });
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ message: 'יש לכתוב את התשובה' });
  if (text.length > MAX_OPTION) return res.status(400).json({ message: `תשובה יכולה להכיל עד ${MAX_OPTION} תווים` });
  if (poll.options.length >= MAX_TOTAL_OPTIONS) return res.status(400).json({ message: `בסקר יכולות להיות עד ${MAX_TOTAL_OPTIONS} תשובות` });
  if (poll.options.some((o) => o.toLowerCase() === text.toLowerCase())) return res.status(400).json({ message: 'התשובה הזו כבר קיימת' });
  poll.options.push(text);
  await poll.save();
  return respond(res, poll, req, 201);
});

// ביטול כל הבחירות שלי
router.delete('/:id/vote', async (req, res) => {
  const poll = await load(req, res);
  if (!poll) return undefined;
  if (poll.closedAt) return res.status(400).json({ message: 'הסקר כבר נסגר' });
  poll.votes = poll.votes.filter((v) => !sameId(v.user, req.user._id));
  await poll.save();
  return respond(res, poll, req);
});

// סגירת הסקר ושליחת התוצאה (מי שפתח אותו, או מנהל)
router.post('/:id/close', async (req, res) => {
  const poll = await load(req, res);
  if (!poll) return undefined;
  if (!canManage(poll, req)) return res.status(403).json({ message: 'רק מי שפתח את הסקר יכול לסגור אותו' });
  if (poll.closedAt) return respond(res, poll, req);
  poll.closedAt = new Date();
  await poll.save();
  const to = await audienceOf(poll);
  await respond(res, poll, req);

  notify({
    to,
    except: req.user._id,
    title: `📊 תוצאות הסקר: ${poll.question}`,
    body: resultText(poll),
    url: '/polls',
  });
  return undefined;
});

// מחיקת סקר (מי שפתח אותו, או מנהל)
router.delete('/:id', async (req, res) => {
  const poll = await load(req, res);
  if (!poll) return undefined;
  if (!canManage(poll, req)) return res.status(403).json({ message: 'רק מי שפתח את הסקר יכול למחוק אותו' });
  await poll.deleteOne();
  return res.json({ ok: true });
});

module.exports = router;
module.exports.resultText = resultText;
