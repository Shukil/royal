const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const JournalPhoto = require('../models/JournalPhoto');
const JournalNote = require('../models/JournalNote');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { loadAdmin } = require('../middleware/admin');
const { isSiteAdmin } = require('../utils/families');
const drive = require('../utils/drive');
const trip = require('../utils/trip');
const { tripUsers } = require('../utils/members');
const { keepTrip } = require('../utils/tripContext');
const router = express.Router();

// יומן זיכרונות: תמונות ושורה אחת לכל יום של הטיול, עם תיוג של מי שמופיע בתמונה (בשמות, לא זיהוי פנים).
// הקבצים נשמרים ב-Google Drive (utils/drive.js), והמסד שומר רק את הפרטים.
// האתר מקטין כל תמונה בטלפון לפני ההעלאה, וזה גם מוחק ממנה את המיקום ושאר פרטי המצלמה (Journal.jsx)
// ימי הטיול הנוכחי (של הבקשה)
const isTripDate = (date) => Boolean(trip.dayByDate(date));
const MAX_CAPTION = 200;
const MAX_NOTE = 280;
const MAX_TAGS = 30;
// Drive מקבל עד 5MB בהעלאה אחת. הגודל המלא עד 2560 פיקסלים יוצא בדרך כלל 1-2MB
const MAX_FULL = 5 * 1024 * 1024;
const MAX_THUMB = 512 * 1024;
const NOT_FOUND = { message: 'התמונה לא נמצאה' };
const JPEG = (buf) => buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

const fullName = (u) => (u ? `${u.firstName} ${u.lastName}` : 'משתמש שנמחק');
const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a._id || a) === String(b._id || b);

// ===== קישורים חתומים לתמונות =====
// תגית <img> לא שולחת את טוקן ההתחברות, אז כל קישור לתמונה חתום וטוב לזמן מוגבל.
// הקישור קבוע בתוך כל תקופה של 30 יום, כדי שהדפדפן ישמור את התמונה ולא יוריד אותה שוב
const PERIOD = 30 * 24 * 60 * 60 * 1000;
const signature = (id, exp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`journal:${id}:${exp}`).digest('base64url');
const photoUrl = (id, size, now = Date.now()) => {
  const exp = (Math.floor(now / PERIOD) + 2) * PERIOD;
  return `/journal/photos/${id}/${size}?exp=${exp}&sig=${signature(id, exp)}`;
};
const validSignature = (id, exp, sig) => {
  if (!/^\d+$/.test(String(exp)) || Number(exp) < Date.now() || typeof sig !== 'string') return false;
  const expected = Buffer.from(signature(id, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
};

const namesFor = async (photos) => {
  const ids = new Set();
  photos.forEach((p) => {
    ids.add(String(p.user));
    p.tags.forEach((t) => ids.add(String(t)));
  });
  const users = await User.find({ _id: { $in: [...ids] } }).select('firstName lastName').lean();
  return new Map(users.map((u) => [String(u._id), fullName(u)]));
};

const toPhoto = (p, names, req) => ({
  id: String(p._id),
  date: p.date,
  by: { id: String(p.user), name: names.get(String(p.user)) || 'משתמש שנמחק' },
  caption: p.caption,
  // מי שנמחק מהאתר יורד מהתיוגים
  tags: p.tags.filter((t) => names.has(String(t))).map((t) => ({ id: String(t), name: names.get(String(t)) })),
  thumb: photoUrl(p._id, 'thumb'),
  full: photoUrl(p._id, 'full'),
  canEdit: sameId(p.user, req.user._id) || req.isAdmin,
  // "תמונת היום": כמה בחרו בה, והאם אני בחרתי. רק מספר, בלי מי בחר
  votes: (p.votes || []).length,
  myVote: (p.votes || []).some((v) => sameId(v, req.user._id)),
  createdAt: p.createdAt,
});

const toPhotos = async (photos, req) => {
  const names = await namesFor(photos);
  return photos.map((p) => toPhoto(p, names, req));
};

const toNotes = async (date) => {
  const notes = await JournalNote.find({ date }).sort({ updatedAt: 1 }).populate('user', 'firstName lastName').lean();
  return notes.filter((n) => n.user).map((n) => ({ user: String(n.user._id), name: fullName(n.user), text: n.text }));
};

// תיוגים: רק משתמשים קיימים, בלי כפילויות
const cleanTags = async (raw) => {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  const ids = [...new Set(list.map((t) => String(t).trim()).filter((t) => mongoose.isValidObjectId(t)))];
  if (ids.length > MAX_TAGS) return null;
  // רק חברי הטיול הנוכחי
  const users = await tripUsers({ _id: { $in: ids } }, { select: '_id' });
  return users.map((u) => u._id);
};

const cleanCaption = (raw) => {
  const caption = String(raw ?? '').trim();
  return caption.length > MAX_CAPTION ? null : caption;
};

const driveError = (res, err) => {
  if (!(err instanceof drive.DriveError)) throw err;
  return res.status(503).json({ message: err.message, code: err.code });
};

// ===== החיבור ל-Google Drive (פעם אחת, מנהל אתר) =====
const redirectUri = (req) => process.env.GOOGLE_REDIRECT_URI || `${req.protocol}://${req.get('host')}/api/journal/drive/callback`;
const siteUrl = () => String(process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '');
const STATE_PURPOSE = 'drive-connect';

// Google מחזיר לכאן את הדפדפן אחרי האישור. אין כאן טוקן התחברות של האתר, ולכן ה-state חתום
// ומזהה את מנהל האתר שלחץ על "לחבר"
router.get('/drive/callback', async (req, res) => {
  const back = (result) => res.redirect(`${siteUrl()}/journal?drive=${result}`);
  let state;
  try {
    state = jwt.verify(String(req.query.state || ''), process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return back('failed');
  }
  if (state.purpose !== STATE_PURPOSE || !mongoose.isValidObjectId(state.sub)) return back('failed');
  const user = await User.findById(state.sub).lean();
  if (!isSiteAdmin(user) || !req.query.code) return back(req.query.error === 'access_denied' ? 'cancelled' : 'failed');
  try {
    await drive.exchangeCode({ code: String(req.query.code), redirectUri: redirectUri(req), userId: user._id });
  } catch (err) {
    if (!(err instanceof drive.DriveError)) throw err;
    return back('failed');
  }
  return back('connected');
});

// הקבצים עצמם, לתגית <img>. בלי התחברות, עם קישור חתום (למעלה)
router.get('/photos/:id/:size', async (req, res) => {
  const { id, size } = req.params;
  if (!['thumb', 'full'].includes(size) || !mongoose.isValidObjectId(id)) return res.status(404).json(NOT_FOUND);
  if (!validSignature(id, req.query.exp, req.query.sig)) return res.status(403).json({ message: 'הקישור לתמונה פג' });
  // הקישור החתום הוא ההרשאה, ואין כאן התחברות, ולכן החיפוש בכל הטיולים (utils/tripScope.js)
  const photo = await JournalPhoto.findById(id).setOptions({ allTrips: true }).lean();
  if (!photo) return res.status(404).json(NOT_FOUND);
  let file;
  try {
    file = await drive.downloadPhoto(size === 'thumb' ? photo.thumbId : photo.driveId);
  } catch (err) {
    return driveError(res, err);
  }
  if (!file) return res.status(404).json(NOT_FOUND);
  const maxAge = Math.max(0, Math.floor((Number(req.query.exp) - Date.now()) / 1000));
  res.set({
    'Content-Type': 'image/jpeg',
    'Cache-Control': `private, max-age=${Math.min(maxAge, 30 * 24 * 60 * 60)}, immutable`,
  });
  if (file.headers.get('content-length')) res.set('Content-Length', file.headers.get('content-length'));
  Readable.fromWeb(file.body).on('error', () => res.destroy()).pipe(res);
});

router.use(auth, loadAdmin);

// מה האתר צריך כדי להציג את היומן: האם הוא מחובר ל-Drive, מי אפשר לתייג, וכמה תמונות יש בכל יום
router.get('/info', async (req, res) => {
  const [connected, users, counts] = await Promise.all([
    drive.isConnected(),
    tripUsers({}, { select: 'firstName lastName', sort: { firstName: 1, lastName: 1 } }),
    JournalPhoto.aggregate([{ $group: { _id: '$date', n: { $sum: 1 } } }]),
  ]);
  res.json({
    connected,
    configured: drive.isConfigured(),
    canConnect: req.isSiteAdmin,
    people: users.map((u) => ({ id: String(u._id), name: fullName(u) })),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
  });
});

router.get('/drive/connect', (req, res) => {
  if (!req.isSiteAdmin) return res.status(403).json({ message: 'רק מנהלי האתר יכולים לחבר את היומן ל-Google Drive' });
  if (!drive.isConfigured()) {
    return res.status(503).json({ message: 'חסרים בשרת GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET (ההסבר ב-README)', code: 'not_configured' });
  }
  const state = jwt.sign({ purpose: STATE_PURPOSE, sub: String(req.user._id) }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '15m' });
  res.json({ url: drive.authUrl({ state, redirectUri: redirectUri(req) }) });
});

// היום: התמונות לפי סדר ההעלאה, והשורות של כולם
router.get('/day/:date', async (req, res) => {
  const { date } = req.params;
  if (!isTripDate(date)) return res.status(404).json({ message: 'היום לא נמצא' });
  const photos = await JournalPhoto.find({ date }).sort({ createdAt: 1 }).lean();
  res.json({ photos: await toPhotos(photos, req), notes: await toNotes(date) });
});

// ספר הזיכרונות להדפסה: כל הימים שיש בהם תמונות או שורות, לפי סדר הטיול
router.get('/book', async (req, res) => {
  const [photos, notes] = await Promise.all([
    JournalPhoto.find().sort({ createdAt: 1 }).lean(),
    JournalNote.find().sort({ updatedAt: 1 }).populate('user', 'firstName lastName').lean(),
  ]);
  const all = await toPhotos(photos, req);
  const days = trip.TRIP_DAYS.map((d) => ({
    date: d.date,
    photos: all.filter((p) => p.date === d.date),
    notes: notes.filter((n) => n.date === d.date && n.user).map((n) => ({ user: String(n.user._id), name: fullName(n.user), text: n.text })),
  })).filter((d) => d.photos.length > 0 || d.notes.length > 0);
  res.json({ days });
});

// כל התמונות שמישהו מתויג בהן, מכל הימים
router.get('/person/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'המשתמש לא נמצא' });
  const photos = await JournalPhoto.find({ tags: req.params.id }).sort({ date: 1, createdAt: 1 }).lean();
  res.json({ photos: await toPhotos(photos, req) });
});

// העלאה: גוף הבקשה הוא שתי תמונות JPEG ברצף, הקטנה ואחריה הגדולה, ו-thumbBytes אומר איפה מתחילה הגדולה.
// כך כל תמונה עולה בבקשה אחת
router.post('/photos', keepTrip(express.raw({ type: 'image/jpeg', limit: MAX_FULL + MAX_THUMB })), async (req, res) => {
  const { date } = req.query;
  if (!isTripDate(date)) return res.status(400).json({ message: 'צריך לבחור יום של הטיול' });
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const split = Number(req.query.thumbBytes);
  if (!Number.isInteger(split) || split <= 0 || split > MAX_THUMB || split >= body.length) {
    return res.status(400).json({ message: 'התמונה לא הגיעה בשלמותה' });
  }
  const thumb = body.subarray(0, split);
  const full = body.subarray(split);
  if (!JPEG(thumb) || !JPEG(full)) return res.status(400).json({ message: 'אפשר להעלות רק תמונות' });
  if (full.length > MAX_FULL) return res.status(413).json({ message: 'התמונה גדולה מדי' });
  const caption = cleanCaption(req.query.caption);
  if (caption === null) return res.status(400).json({ message: `כיתוב עד ${MAX_CAPTION} תווים` });
  const tags = await cleanTags(req.query.tags);
  if (!tags) return res.status(400).json({ message: `אפשר לתייג עד ${MAX_TAGS} אנשים` });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `${date} ${req.user.firstName} ${stamp}.jpg`;
  const results = await Promise.allSettled([
    drive.uploadPhoto({ date, name, buffer: full }),
    drive.uploadPhoto({ date, name: `קטנה ${name}`, buffer: thumb, thumb: true }),
  ]);
  const failed = results.find((r) => r.status === 'rejected');
  if (failed) {
    // אחת נשמרה והשנייה לא: מוחקים את מה שנשמר, כדי שלא יישאר קובץ יתום ב-Drive
    await Promise.allSettled(results.filter((r) => r.status === 'fulfilled').map((r) => drive.deletePhoto(r.value)));
    return driveError(res, failed.reason);
  }
  const photo = await JournalPhoto.create({
    date, user: req.user._id, driveId: results[0].value, thumbId: results[1].value, caption, tags,
  });
  const [out] = await toPhotos([photo.toObject()], req);
  res.status(201).json({ photo: out });
});

const findEditable = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  const photo = await JournalPhoto.findById(req.params.id);
  if (!photo) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  if (!sameId(photo.user, req.user._id) && !req.isAdmin) {
    res.status(403).json({ message: 'רק מי שהעלה את התמונה יכול לשנות אותה' });
    return null;
  }
  return photo;
};

// שינוי הכיתוב והתיוגים
router.put('/photos/:id', async (req, res) => {
  const photo = await findEditable(req, res);
  if (!photo) return undefined;
  const body = req.body || {};
  if (body.caption !== undefined) {
    const caption = cleanCaption(body.caption);
    if (caption === null) return res.status(400).json({ message: `כיתוב עד ${MAX_CAPTION} תווים` });
    photo.caption = caption;
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags)) return res.status(400).json({ message: 'הנתונים שנשלחו אינם תקינים' });
    const tags = await cleanTags(body.tags);
    if (!tags) return res.status(400).json({ message: `אפשר לתייג עד ${MAX_TAGS} אנשים` });
    photo.tags = tags;
  }
  await photo.save();
  const [out] = await toPhotos([photo.toObject()], req);
  return res.json({ photo: out });
});

// "תמונת היום": כל אחד בוחר תמונה אחת לכל יום. בחירה בתמונה מבטלת את הבחירה הקודמת שלו באותו יום,
// ו-vote: false מבטל אותה. התשובה היא כל התמונות של היום, כי הספירה משתנה גם בתמונה הקודמת
router.put('/photos/:id/vote', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json(NOT_FOUND);
  const photo = await JournalPhoto.findById(req.params.id).select('date').lean();
  if (!photo) return res.status(404).json(NOT_FOUND);
  const me = req.user._id;
  await JournalPhoto.updateMany({ date: photo.date, votes: me }, { $pull: { votes: me } });
  if (req.body?.vote !== false) await JournalPhoto.updateOne({ _id: photo._id }, { $addToSet: { votes: me } });
  const photos = await JournalPhoto.find({ date: photo.date }).sort({ createdAt: 1 }).lean();
  return res.json({ photos: await toPhotos(photos, req) });
});

// מחיקה: גם מ-Drive. אם היומן כבר לא מחובר ל-Drive, נמחקת רק הרשומה באתר
router.delete('/photos/:id', async (req, res) => {
  const photo = await findEditable(req, res);
  if (!photo) return undefined;
  try {
    await Promise.all([drive.deletePhoto(photo.driveId), drive.deletePhoto(photo.thumbId)]);
  } catch (err) {
    if (!(err instanceof drive.DriveError) || err.code !== 'not_connected') return driveError(res, err);
  }
  await photo.deleteOne();
  return res.json({ ok: true });
});

// השורה שלי ליום. טקסט ריק מוחק אותה
router.put('/notes/:date', async (req, res) => {
  const { date } = req.params;
  if (!isTripDate(date)) return res.status(404).json({ message: 'היום לא נמצא' });
  const raw = req.body?.text;
  if (typeof raw !== 'string') return res.status(400).json({ message: 'הנתונים שנשלחו אינם תקינים' });
  const text = raw.trim();
  if (text.length > MAX_NOTE) return res.status(400).json({ message: `עד ${MAX_NOTE} תווים` });
  if (text) {
    await JournalNote.updateOne({ date, user: req.user._id }, { text, updatedAt: new Date() }, { upsert: true });
  } else {
    await JournalNote.deleteOne({ date, user: req.user._id });
  }
  res.json({ notes: await toNotes(date) });
});

module.exports = router;
module.exports.photoUrl = photoUrl;
