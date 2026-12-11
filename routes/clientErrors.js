const express = require('express');
const ClientError = require('../models/ClientError');
const auth = require('../middleware/auth');
const { loadAdmin, requireAdmin } = require('../middleware/admin');
const { clientErrorLimits } = require('../middleware/rateLimits');

// דיווח על תקלות באתר (cruise-frontend/src/errorReport.js), כדי שמנהלים ידעו על תקלה גם אם אף אחד לא סיפר.
// report: האתר שולח דיווח, גם בלי התחברות (תקלה יכולה לקרות גם בדף ההתחברות). לא נשמר שום פרט על מי שדיווח.
// admin: מנהלים רואים את התקלות מקובצות ומוחקים אותן (נמחקות לבד אחרי KEEP_DAYS ימים)
const { KEEP_DAYS, KINDS } = ClientError;
const DAY = 24 * 60 * 60 * 1000;
// תקרה למקרה של הצפה: מעבר לזה דיווחים חדשים לא נשמרים עד שישנים נמחקים
const MAX_STORED = 2000;
const MAX_GROUPS = 100;

const oneLine = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// גם אם האתר שלח מייל, מספר ארוך או כתובת עם פרמטרים, הם לא נשמרים
const scrub = (text) => text
  .replace(/\S+@\S+/g, '…')
  .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1')
  .replace(/\+?\d[\d\s\-./]{5,}\d/g, '…');

// דף: רק הנתיב, ומזהים (של אירוע, למשל) מוחלפים ב-:id
const cleanPage = (value) => {
  const path = String(value ?? '').split(/[?#]/)[0].trim();
  if (!path.startsWith('/')) return '';
  return path
    .split('/')
    .map((part) => (/^[0-9a-f]{24}$/i.test(part) || /\d{3,}/.test(part) ? ':id' : part))
    .join('/')
    .slice(0, 100);
};

// הקבוצה: סוג התקלה וההודעה, בלי מספרים (שורה, עמודה, מזהה) שמשתנים בין פעם לפעם
const groupKey = (kind, message) => `${kind}|${message.toLowerCase().replace(/\d+/g, '#')}`;

const report = express.Router();
report.post('/', clientErrorLimits, async (req, res) => {
  const body = req.body || {};
  const kind = KINDS.includes(body.kind) ? body.kind : null;
  const message = scrub(oneLine(body.message, 300));
  if (!kind || message.length < 2) return res.status(400).json({ message: 'הדיווח ריק' });

  if ((await ClientError.estimatedDocumentCount()) < MAX_STORED) {
    await ClientError.create({
      kind,
      message,
      page: cleanPage(body.page),
      version: oneLine(body.version, 20).replace(/[^\w.-]/g, ''),
      device: oneLine(body.device, 40),
      offline: body.offline === true,
      key: groupKey(kind, message),
    });
  }
  res.status(204).end();
});

const admin = express.Router();
admin.use(auth, loadAdmin, requireAdmin);

// התקלות מקובצות: כמה פעמים קרו, באילו דפים, גרסאות ומכשירים, ומתי בפעם האחרונה
admin.get('/', async (req, res) => {
  const since = new Date(Date.now() - KEEP_DAYS * DAY);
  const [groups, total] = await Promise.all([
    ClientError.aggregate([
      { $match: { createdAt: { $gt: since } } },
      { $sort: { createdAt: 1 } },
      {
        $group: {
          _id: '$key',
          kind: { $last: '$kind' },
          message: { $last: '$message' },
          count: { $sum: 1 },
          lastAt: { $max: '$createdAt' },
          pages: { $addToSet: '$page' },
          versions: { $addToSet: '$version' },
          devices: { $addToSet: '$device' },
          offline: { $sum: { $cond: ['$offline', 1, 0] } },
        },
      },
      { $sort: { lastAt: -1 } },
      { $limit: MAX_GROUPS },
    ]),
    ClientError.countDocuments({ createdAt: { $gt: since } }),
  ]);
  const few = (list) => list.filter(Boolean).sort().slice(0, 5);
  res.json({
    groups: groups.map((g) => ({
      key: g._id,
      kind: g.kind,
      message: g.message,
      count: g.count,
      lastAt: g.lastAt,
      pages: few(g.pages),
      versions: few(g.versions),
      devices: few(g.devices),
      offline: g.offline,
    })),
    total,
    keepDays: KEEP_DAYS,
  });
});

// מחיקה של קבוצה אחת (?key=), או של כולן (?all=1)
admin.delete('/', async (req, res) => {
  if (req.query.all === '1') {
    await ClientError.deleteMany({});
    return res.json({ ok: true });
  }
  const key = typeof req.query.key === 'string' ? req.query.key : '';
  if (!key) return res.status(400).json({ message: 'לא נבחרה תקלה' });
  await ClientError.deleteMany({ key });
  res.json({ ok: true });
});

module.exports = { report, admin, cleanPage, scrub };
