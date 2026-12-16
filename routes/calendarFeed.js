const crypto = require('node:crypto');
const express = require('express');
const Event = require('../models/Event');
const CalendarFeed = require('../models/CalendarFeed');
const auth = require('../middleware/auth');
const currentTrip = require('../utils/currentTrip');
const { runInTrip } = require('../utils/tripContext');
const { myMember } = require('../utils/members');
const { icsFeed } = require('../utils/ics');

// יומן שמתעדכן לבד: לכל אדם קישור אישי (קוד אקראי בכתובת) לקובץ יומן של הלו"ז שלו בטיול.
// מוסיפים אותו פעם אחת ליומן של הטלפון (Apple, Google, Outlook), והיומן מושך ממנו שינויים לבד.
// הקובץ כולל רק מה שהאדם רואה באתר: אירועים לכולם, של המשפחה שלו, שהוא יצר או שהוזמן אליהם,
// בלי אירועים שסימן בהם "לא מגיע". הקישור לא דורש התחברות, ולכן מי שמחזיק אותו רואה את הלו"ז:
// אפשר להחליף אותו (הקודם מפסיק לעבוד) או לבטל אותו
const router = express.Router();

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const FILE_RE = /^([a-f0-9]{64})\.ics$/;
const hashOf = (token) => crypto.createHash('sha256').update(token).digest('hex');
const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a._id || a) === String(b._id || b);

// הקובץ עצמו, בלי התחברות. קוד לא מוכר (או שבוטל) מקבל 404 בלי פרטים
router.get('/:file', async (req, res, next) => {
  const m = FILE_RE.exec(req.params.file);
  if (!m) return next();
  // הקישור עצמו קובע את הטיול, ולכן החיפוש בכל הטיולים (אין כאן התחברות, utils/tripScope.js)
  const feed = await CalendarFeed.findOne({ tokenHash: hashOf(m[1]) }).setOptions({ allTrips: true }).lean();
  if (!feed) return res.status(404).type('text/plain').send('not found');

  // הטיול של הקישור. טיול שנמחק: 404. קישור ישן שנוצר בלי טיול: ההפלגה (הטיול הראשי)
  const trip = feed.trip ? await currentTrip.byId(feed.trip) : null;
  if (feed.trip && !trip) return res.status(404).type('text/plain').send('not found');

  const body = await runInTrip(trip || currentTrip.get(), async () => {
    // מי שהוסר מהטיול כבר לא מקבל את הלו"ז
    const me = await myMember(feed.user, 'family');
    if (!me) return null;
    const or = [{ type: 'all' }, { createdBy: feed.user }, { type: 'custom', invitees: feed.user }];
    if (me.family) or.push({ type: 'family', family: me.family });
    const events = await Event.find({ $or: or }).lean();
    const mine = events
      .filter((e) => !e.rsvps?.some((r) => sameId(r.user, feed.user) && r.status === 'no'))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
    const shown = currentTrip.get();
    const param = trip && !currentTrip.isPrimary(trip._id) ? `?trip=${trip._id}` : '';
    return icsFeed({
      name: shown?.name || 'הלו״ז של הטיול',
      url: `${CLIENT_URL}/schedule${param}`,
      events: mine.map((e) => ({
        id: String(e._id),
        title: e.title,
        date: e.date,
        allDay: Boolean(e.allDay),
        time: e.time || '',
        endTime: e.endTime || '',
        location: e.location || '',
        description: e.description || '',
      })),
    });
  });
  if (!body) return res.status(404).type('text/plain').send('not found');

  await CalendarFeed.updateOne({ _id: feed._id }, { $set: { lastUsedAt: new Date() } }).setOptions({ allTrips: true });
  res.set('Cache-Control', 'private, max-age=300');
  res.type('text/calendar; charset=utf-8').send(body);
});

// ===== ניהול הקישור, למשתמש המחובר בטיול הנוכחי =====
router.use(auth);

const feedUrl = (req, token) => `${req.protocol}://${req.get('host')}${req.baseUrl}/${token}.ics`;

router.get('/', async (req, res) => {
  const feed = await CalendarFeed.findOne({ user: req.userId }).lean();
  res.json({ active: Boolean(feed), createdAt: feed?.createdAt || null, lastUsedAt: feed?.lastUsedAt || null });
});

// קישור חדש. הקודם (אם היה) מפסיק לעבוד. הקישור מוצג רק עכשיו, כי נשמר רק ה-hash שלו
router.post('/', async (req, res) => {
  const token = crypto.randomBytes(32).toString('hex');
  await CalendarFeed.deleteMany({ user: req.userId });
  const feed = await CalendarFeed.create({ user: req.userId, tokenHash: hashOf(token) });
  res.status(201).json({ url: feedUrl(req, token), active: true, createdAt: feed.createdAt, lastUsedAt: null });
});

router.delete('/', async (req, res) => {
  await CalendarFeed.deleteMany({ user: req.userId });
  res.json({ active: false, createdAt: null, lastUsedAt: null });
});

module.exports = router;
