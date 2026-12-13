const express = require('express');
const UnansweredQuestion = require('../models/UnansweredQuestion');
const HelperInfo = require('../models/HelperInfo');
const Cabin = require('../models/Cabin');
const Family = require('../models/Family');
const auth = require('../middleware/auth');
const { loadAdmin, requireAdmin } = require('../middleware/admin');
const { helperQuestionLimits } = require('../middleware/rateLimits');
const trip = require('../utils/trip');
const { familyLabel } = require('../utils/families');
const router = express.Router();

// הצ׳אט של "שאלות מהירות" (cruise-frontend/src/HelperChatPanel.jsx):
// 1. שאלה שהצ׳אט לא מצא לה תשובה נשלחת לכאן בלי שום פרט על מי ששאל, ונמחקת לבד אחרי KEEP_DAYS ימים.
//    מנהלים רואים את השאלות מקובצות, כדי לדעת מה להוסיף לצ׳אט.
// 2. פרטים שחסרים באתר ומנהלים ממלאים: מספר החירום של הספינה, סוכן הנמל בכל נמל, תחנת ההתכנסות של כל חדר,
//    ולכל משפחה מוקד ביטוח הנסיעות והטלפונים של בני המשפחה. כל משתמש מקבל רק את החדר שלו ואת המשפחה שלו
const { KEEP_DAYS } = UnansweredQuestion;
const DAY = 24 * 60 * 60 * 1000;
const MAX_QUESTION = 200;
// תקרה למקרה של הצפה: מעבר לזה שאלות חדשות לא נשמרות עד שישנות נמחקות
const MAX_STORED = 3000;
const MAX_GROUPS = 200;
const MAX_PHONES = 12;
const MAX_NAME = 30;
const MAX_STATION = 40;

// ימי הנמל שבהם יורדים לחוף (לא יום העלייה לספינה), לפי tripSchedule.json
const portIds = () => trip.TRIP_DAYS.filter((d) => d.arrive && d.boardBy).map((d) => d.id);

router.use(auth, loadAdmin);

// ===== טקסט =====

const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

// לא שומרים מייל או מספר ארוך (טלפון, כרטיס, דרכון) גם אם מישהו כתב אותם בשאלה
const scrub = (text) => text
  .replace(/\S+@\S+/g, '…')
  .replace(/\+?\d[\d\s\-./]{5,}\d/g, '…');

// הטקסט בצורה אחידה לקיבוץ: בלי ניקוד, פיסוק ואותיות גדולות
const groupKey = (text) => text
  .toLowerCase()
  .replace(/[֑-ׇ]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

// מספר טלפון: ספרות, רווחים, מקפים וסוגריים, אפשר עם + בהתחלה. גם שלוחה קצרה בספינה (2 ספרות ומעלה)
const PHONE_RE = /^\+?\d[\d\s\-()]*$/;
const phoneError = (value, label) => {
  if (!value) return null;
  const digits = value.replace(/\D/g, '').length;
  if (value.length > 24 || !PHONE_RE.test(value) || digits < 2 || digits > 15) return `${label}: צריך לכתוב מספר טלפון (ספרות, אפשר עם + בהתחלה)`;
  return null;
};

// ===== לכל המשתמשים =====

// שאלה שהצ׳אט לא ענה עליה. נשמר רק הטקסט והשעה
router.post('/unanswered', helperQuestionLimits, async (req, res) => {
  const text = scrub(oneLine(req.body?.text));
  if (text.length < 2) return res.status(400).json({ message: 'השאלה ריקה' });
  if (text.length > MAX_QUESTION) return res.status(400).json({ message: `השאלה יכולה להכיל עד ${MAX_QUESTION} תווים` });
  const key = groupKey(text);
  if (!key) return res.status(400).json({ message: 'השאלה ריקה' });

  if ((await UnansweredQuestion.estimatedDocumentCount()) < MAX_STORED) {
    await UnansweredQuestion.create({ text, key });
  }
  res.status(204).end();
});

const tripInfo = async () => {
  const info = await HelperInfo.findOne({ key: 'trip' }).lean();
  const agents = info?.portAgents || {};
  return {
    shipEmergency: info?.shipEmergency || '',
    portAgents: Object.fromEntries(portIds().filter((id) => agents[id]).map((id) => [id, agents[id]])),
  };
};

// הפרטים לתשובות של הצ׳אט: הכלליים, תחנת ההתכנסות של החדר שלי, והפרטים של המשפחה שלי בלבד
router.get('/info', async (req, res) => {
  const me = req.user;
  const [general, cabin, family] = await Promise.all([
    tripInfo(),
    me.cabinNumber ? Cabin.findOne({ number: me.cabinNumber }).select('musterStation').lean() : null,
    me.family ? Family.findOne({ key: me.family }).select('insuranceLine phones').lean() : null,
  ]);
  res.json({
    ...general,
    musterStation: cabin?.musterStation || '',
    family: family ? { insuranceLine: family.insuranceLine || '', phones: family.phones || [] } : null,
  });
});

// ===== למנהלים =====

// השאלות מקובצות: כמה פעמים נשאלו ומתי בפעם האחרונה, מהנפוצה לנדירה
router.get('/admin/unanswered', requireAdmin, async (req, res) => {
  const since = new Date(Date.now() - KEEP_DAYS * DAY);
  const [groups, total] = await Promise.all([
    UnansweredQuestion.aggregate([
      { $match: { createdAt: { $gt: since } } },
      { $sort: { createdAt: 1 } },
      { $group: { _id: '$key', text: { $last: '$text' }, count: { $sum: 1 }, lastAt: { $max: '$createdAt' } } },
      { $sort: { count: -1, lastAt: -1 } },
      { $limit: MAX_GROUPS },
    ]),
    UnansweredQuestion.countDocuments({ createdAt: { $gt: since } }),
  ]);
  res.json({
    groups: groups.map((g) => ({ key: g._id, text: g.text, count: g.count, lastAt: g.lastAt })),
    total,
    keepDays: KEEP_DAYS,
  });
});

// מחיקה של קבוצה אחת (?key=), או של כולן (?all=1)
router.delete('/admin/unanswered', requireAdmin, async (req, res) => {
  if (req.query.all === '1') {
    await UnansweredQuestion.deleteMany({});
    return res.json({ ok: true });
  }
  const key = typeof req.query.key === 'string' ? req.query.key : '';
  if (!key) return res.status(400).json({ message: 'לא נבחרה שאלה' });
  await UnansweredQuestion.deleteMany({ key });
  res.json({ ok: true });
});

const familyDetails = async (key) => {
  if (!key) return null;
  const family = await Family.findOne({ key }).select('key label insuranceLine phones').lean();
  if (!family) return null;
  return { key, label: familyLabel(key) || family.label, insuranceLine: family.insuranceLine || '', phones: family.phones || [] };
};

const details = async (me) => {
  const [general, cabins, family] = await Promise.all([
    tripInfo(),
    Cabin.find().select('number musterStation').sort({ number: 1 }).lean(),
    familyDetails(me.family),
  ]);
  return {
    ...general,
    ports: portIds(),
    cabins: cabins.map((c) => ({ number: c.number, musterStation: c.musterStation || '' })),
    family,
  };
};

// הפרטים שהצ׳אט משתמש בהם. המשפחה: רק של המנהל עצמו
router.get('/admin/details', requireAdmin, async (req, res) => {
  res.json(await details(req.me));
});

// פרטים כלליים: מספר החירום של הספינה, סוכני הנמל ותחנות ההתכנסות של החדרים. שדה ריק מוחק את הערך
router.put('/admin/details', requireAdmin, async (req, res) => {
  const body = req.body || {};
  const shipEmergency = oneLine(body.shipEmergency);
  const errors = [phoneError(shipEmergency, 'מספר החירום של הספינה')];

  const agentsIn = body.portAgents && typeof body.portAgents === 'object' ? body.portAgents : {};
  const portAgents = {};
  for (const id of Object.keys(agentsIn)) {
    if (!portIds().includes(id)) return res.status(400).json({ message: 'נמל לא מוכר' });
    const number = oneLine(agentsIn[id]);
    errors.push(phoneError(number, 'סוכן הנמל'));
    if (number) portAgents[id] = number;
  }

  const stationsIn = body.musterStations && typeof body.musterStations === 'object' ? body.musterStations : {};
  const stations = Object.entries(stationsIn).map(([number, value]) => [number, oneLine(value)]);
  if (stations.some(([, v]) => v.length > MAX_STATION)) errors.push(`תחנת ההתכנסות יכולה להכיל עד ${MAX_STATION} תווים`);
  const error = errors.find(Boolean);
  if (error) return res.status(400).json({ message: error });

  if (stations.length) {
    const known = new Set((await Cabin.find({ number: { $in: stations.map(([n]) => n) } }).select('number').lean()).map((c) => c.number));
    if (stations.some(([n]) => !known.has(n))) return res.status(400).json({ message: 'חדר לא מוכר' });
    await Cabin.bulkWrite(stations.map(([number, musterStation]) => ({
      updateOne: { filter: { number }, update: { $set: { musterStation } } },
    })));
  }

  await HelperInfo.updateOne(
    { key: 'trip' },
    { $set: { shipEmergency, portAgents, updatedAt: new Date() } },
    { upsert: true },
  );
  res.json(await details(req.me));
});

// הפרטים של המשפחה של המנהל: מוקד ביטוח הנסיעות וטלפונים של בני המשפחה. רק בני המשפחה רואים אותם בצ׳אט
router.put('/admin/family', requireAdmin, async (req, res) => {
  const key = req.me.family;
  if (!key || !(await Family.exists({ key }))) return res.status(400).json({ message: 'החשבון שלך לא משויך למשפחה' });

  const insuranceLine = oneLine(req.body?.insuranceLine);
  const list = Array.isArray(req.body?.phones) ? req.body.phones : [];
  if (list.length > MAX_PHONES) return res.status(400).json({ message: `אפשר לשמור עד ${MAX_PHONES} טלפונים` });
  const phones = list
    .map((p) => ({ name: oneLine(p?.name), number: oneLine(p?.number) }))
    .filter((p) => p.name || p.number);

  const error = [phoneError(insuranceLine, 'מוקד הביטוח')]
    .concat(phones.map((p) => (!p.name || !p.number ? 'לכל טלפון צריך שם ומספר' : null)))
    .concat(phones.map((p) => (p.name.length > MAX_NAME ? `השם יכול להכיל עד ${MAX_NAME} תווים` : null)))
    .concat(phones.map((p) => phoneError(p.number, p.name)))
    .find(Boolean);
  if (error) return res.status(400).json({ message: error });

  await Family.updateOne({ key }, { $set: { insuranceLine, phones } });
  res.json(await details(req.me));
});

module.exports = router;
