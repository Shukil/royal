const jwt = require('jsonwebtoken');
const User = require('../models/User');
const trip = require('../utils/trip');
const { resolveTrip, overlay, fileMode } = require('../utils/members');
const { runInTrip } = require('../utils/tripContext');

const EXPIRED = { message: 'פג תוקף ההתחברות, יש להתחבר מחדש' };

const DAY_MS = 24 * 60 * 60 * 1000;

// משך ההתחברות: עם "השאר אותי מחובר" 30 יום שמתחדשים (האתר מבקש טוקן חדש פעם ביום כשיש אינטרנט,
// /auth/refresh), ובלעדיו 15 דקות בלי פעילות. בזמן שמשתמשים באתר, הדפדפן מחדש את הטוקן הקצר,
// כך שהניתוק קורה רק אחרי 15 דקות בלי שימוש
const REMEMBER_MS = 30 * DAY_MS;
const SESSION_TTL = '15m';

// על הספינה כמעט אין אינטרנט, ואי אפשר לחדש את הטוקן או להתחבר מחדש. לכן טוקן ארוך שנוצר מ-45 יום
// לפני היום הראשון של הטיול ועד סופו תקף לפחות עד 3 ימים אחרי הירידה מהספינה. כך מי שפתח את האתר
// עם אינטרנט בחודש וחצי שלפני הטיול לא יתנתק באמצע
// (התאריכים מהטיול הנוכחי ב-utils/trip.js, ולכן מחושבים בכל פעם מחדש)
const coverFrom = () => Date.parse(`${trip.TRIP_DAYS[0].date}T00:00:00Z`) - 45 * DAY_MS;
const coverUntil = () => Date.parse(`${trip.TRIP_DAYS.at(-1).date}T00:00:00Z`) + 3 * DAY_MS;

// מתי פג טוקן של "השאר אותי מחובר" שנוצר עכשיו (במילישניות)
const rememberExpiry = (now = Date.now()) => {
  const normal = now + REMEMBER_MS;
  const until = coverUntil();
  if (now >= coverFrom() && now < until) return Math.max(normal, until);
  return normal;
};

// יוצר טוקן התחברות. v הוא מספר הגרסה של הסיסמה: כשמחליפים סיסמה הוא עולה,
// וכל הטוקנים הישנים (במכשירים אחרים) מפסיקים לעבוד. r: האם סימנו "השאר אותי מחובר"
const signToken = (user, remember, now = Date.now()) =>
  jwt.sign({ userId: user._id, v: user.tokenVersion || 0, r: Boolean(remember) }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: remember ? Math.ceil((rememberExpiry(now) - now) / 1000) : SESSION_TTL,
  });

// הפרטים הבסיסיים של המשתמש המחובר נטענים כאן פעם אחת לכל בקשה ונשמרים ב-req.user,
// כדי שהנתיבים לא יפנו שוב למסד בשביל השם, המשפחה או החדר (בלי סיסמה ובלי הרשימה האישית)
const USER_FIELDS = 'tokenVersion firstName lastName email emailVerified family isAdmin cabinNumber createdAt';

// הטיול שהאתר מבקש: ?trip=<id> (כך התשובות של כל טיול נשמרות בנפרד בעותק ללא אינטרנט של האתר),
// או הכותרת X-Trip. בלי בקשה: הטיול שמוצג כברירת מחדל (utils/members.js)
const requestedTrip = (req) => {
  const value = req.get('x-trip') || (typeof req.query?.trip === 'string' ? req.query.trip : '');
  return String(value || '').trim();
};

const NO_ACCESS = { message: 'אין לך גישה לטיול הזה', code: 'TRIP_ACCESS' };

// מוודא שנשלח טוקן תקין (Authorization: Bearer <token>) ושומר את מזהה המשתמש ב-req.userId.
// אחר כך קובע את הטיול של הבקשה: רק טיול שהמשתמש חבר בו. ב-req.user הפרטים שלו בטיול הזה
// (משפחה, חדר, מנהל), ב-req.trip הטיול וב-req.trips כל הטיולים שלו. כל שאר הבקשה רצה בהקשר
// של הטיול (utils/tripContext.js), וכל שאילתה על נתוני טיול מסוננת אליו (utils/tripScope.js)
const auth = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'יש להתחבר' });

  let payload;
  try {
    // רק HS256, כדי שאי אפשר יהיה להחליף את שיטת החתימה בטוקן מזויף
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json(EXPIRED);
  }

  // טוקנים מלפני שנוספה הגרסה (בלי v) נחשבים גרסה 0
  const user = await User.findById(payload.userId).select(USER_FIELDS).lean();
  if (!user || (payload.v || 0) !== (user.tokenVersion || 0)) return res.status(401).json(EXPIRED);

  req.userId = payload.userId;
  // טוקנים מלפני שנוספה האפשרות (בלי r) היו של 30 יום, אז הם נחשבים "השאר אותי מחובר"
  req.remember = payload.r !== false;

  // בלי טיול במסד: טיול אחד, והפרטים אצל המשתמש (כמו קודם)
  if (fileMode()) {
    req.user = user;
    req.trips = [];
    return next();
  }

  const chosen = await resolveTrip(user, requestedTrip(req));
  if (chosen.error) return res.status(403).json(NO_ACCESS);
  req.user = overlay(user, chosen.member);
  req.account = user;
  req.trip = chosen.trip;
  req.member = chosen.member;
  req.trips = chosen.list;
  return runInTrip(chosen.trip, next);
};

module.exports = auth;
module.exports.signToken = signToken;
module.exports.rememberExpiry = rememberExpiry;
Object.defineProperty(module.exports, 'COVER_UNTIL', { enumerable: true, get: coverUntil });
