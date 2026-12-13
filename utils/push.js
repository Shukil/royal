const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const { isAllowedPushEndpoint } = require('./pushEndpoint');

// התראות לטלפון (Web Push). דורש מפתחות VAPID בסביבה; בלעדיהם ההתראות פשוט כבויות.
// יצירת מפתחות: npx web-push generate-vapid-keys
// רווחים, מירכאות או שם המשתנה שהודבקו בטעות יחד עם הערך מוסרים
const clean = (value) => String(value || '').trim().replace(/^["']|["']$/g, '').replace(/^VAPID_[A-Z_]+\s*=\s*/, '').trim();
const VAPID_PUBLIC_KEY = clean(process.env.VAPID_PUBLIC_KEY);
const VAPID_PRIVATE_KEY = clean(process.env.VAPID_PRIVATE_KEY);
const VAPID_SUBJECT = clean(process.env.VAPID_SUBJECT) || 'mailto:admin@example.com';

// מפתח לא תקין לא מפיל את השרת: ההתראות פשוט כבויות, ובלוג מופיעה הסיבה
let enabled = false;
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    enabled = true;
    console.log('Push notifications are on');
  } catch (err) {
    console.error(`Push notifications are off: invalid VAPID settings (${err.message}). ` +
      'Check that VAPID_PUBLIC_KEY (87 characters) and VAPID_PRIVATE_KEY (43 characters) are not swapped.');
  }
} else {
  console.log('Push notifications are off (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not set)');
}

const publicKey = () => (enabled ? VAPID_PUBLIC_KEY : null);

// הגנה כפולה מפני כתובות לא מורשות (utils/pushEndpoint.js): גם מנוי שכבר נשמר במסד לפני שהבדיקה נוספה
// נמחק ולא מקבל בקשה מהשרת. בנוסף, מגבילים את זמן ההמתנה לתשובה
const SEND_OPTIONS = { timeout: 10 * 1000 };
const onlyAllowed = async (subs) => {
  const bad = subs.filter((s) => !isAllowedPushEndpoint(s.endpoint));
  if (bad.length) await PushSubscription.deleteMany({ _id: { $in: bad.map((s) => s._id) } });
  return subs.filter((s) => !bad.includes(s));
};

// מוחק מהמסד מנויים עם כתובת לא מורשית (רץ כשהשרת עולה)
const purgeInvalidSubscriptions = async () => {
  const all = await PushSubscription.find().select('endpoint').lean();
  const kept = await onlyAllowed(all);
  const removed = all.length - kept.length;
  if (removed) console.warn(`Removed ${removed} push subscription(s) with a disallowed endpoint`);
  return removed;
};

// בתוך בקשה או עבודה של טיול (utils/tripContext.js): "לכולם" הם חברי הטיול בלבד, והקישור בהתראה
// פותח את האתר באותו טיול (?trip=, cruise-frontend/src/tripSelection.js). בהפלגה הקישור לא משתנה
const tripTarget = async () => {
  const { scopeId } = require('./tripScope');
  const currentTrip = require('./currentTrip');
  const id = scopeId();
  if (!id) return null;
  const { tripUsers } = require('./members');
  const members = (await tripUsers({}, { select: '_id' })).map((u) => u._id);
  return { members, param: currentTrip.isPrimary(id) ? null : String(id) };
};
const withTrip = (url, param) => (param ? `${url}${url.includes('?') ? '&' : '?'}trip=${param}` : url);

// שולח התראה. to: רשימת מזהי משתמשים, או null לכולם. except: מי שגרם לשינוי (לא צריך התראה על עצמו).
// ttl: כמה שניות שירות ההתראות מנסה למסור לטלפון כבוי (תזכורת לאירוע לא שווה כלום אחרי שהתחיל).
// לא מחכים לתוצאה ולא מפילים את הבקשה אם השליחה נכשלה
const notify = ({ to = null, except = null, title, body, url = '/', ttl = 12 * 60 * 60 }) => {
  if (!enabled) return;
  (async () => {
    const target = await tripTarget();
    const filter = {};
    if (to) filter.user = { $in: to };
    else if (target) filter.user = { $in: target.members };
    if (except) filter.user = { ...filter.user, $ne: except };
    const subs = await onlyAllowed(await PushSubscription.find(filter).lean());
    const payload = JSON.stringify({ title, body, url: withTrip(url, target?.param) });
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { ...SEND_OPTIONS, TTL: ttl });
      } catch (err) {
        // המנוי בוטל או פג (למשל האפליקציה נמחקה מהטלפון)
        if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
        else console.error('Push failed', err.statusCode || err.message);
      }
    }));
  })().catch((err) => console.error('Push failed', err));
};

// התראת ניסיון למשתמש אחד, שמחכה לתוצאה (כפתור "שלחו לי התראת ניסיון" בדף הלו"ז).
// מחזיר כמה מכשירים קיבלו, ואת קודי השגיאה של מה שנכשל, כדי שאפשר יהיה להבין מה לא עובד
const sendTest = async (user) => {
  if (!enabled) return { enabled: false, sent: 0, failed: [] };
  const subs = await onlyAllowed(await PushSubscription.find({ user }).lean());
  const payload = JSON.stringify({ title: '🔔 התראת ניסיון', body: 'ההתראות עובדות בטלפון הזה!', url: '/schedule' });
  const failed = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { ...SEND_OPTIONS, TTL: 60 * 60 });
      sent += 1;
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteOne({ _id: s._id });
      console.error('Push test failed', err.statusCode || err.message, err.body || '');
      failed.push(err.statusCode || 'error');
    }
  }));
  return { enabled: true, devices: subs.length, sent, failed };
};

module.exports = { publicKey, notify, sendTest, purgeInvalidSubscriptions };
