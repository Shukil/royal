const Event = require('../models/Event');
const ReminderLog = require('../models/ReminderLog');
const PortDay = require('../models/PortDay');
const ShipClock = require('../models/ShipClock');
const AppSetting = require('../models/AppSetting');
const { notify } = require('./push');
const trip = require('./trip');
const { isAdminUser } = require('./families');
const { tripUsers } = require('./members');
const currentTrip = require('./currentTrip');
const { forEachTrip } = require('./tripJobs');

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
// כמה זמן לפני אירוע שולחים תזכורת, וכל כמה זמן בודקים
const LEAD = 30 * MINUTE;
const EVERY = 5 * MINUTE;
// סיכום הבוקר נשלח בימי נמל ובעלייה לספינה, בין 06:30 ל-11:00 בשעה המקומית של אותו יום
const MORNING_FROM = 6 * 60 + 30;
const MORNING_UNTIL = 11 * 60;
// ימים שלפני הטיול ואחריו: שעון ישראל בקיץ (כמו באתר, tripHelper.js)
const ISRAEL_SUMMER = '+03:00';

// שם המקום בכל יום, לכותרת של סיכום הבוקר (ההסברים המלאים נמצאים באתר, tripDays.js)
const PLACES = {
  embark: 'יום העלייה לספינה',
  santorini: 'סנטוריני',
  kusadasi: 'קושאדסי (אפסוס)',
  mykonos: 'מיקונוס',
  naples: 'נאפולי / קאפרי',
};

const placeOf = (day) => PLACES[day.id] || day.place || day.id;

const tzMinutes = (tz) => {
  const [, sign, h, m] = tz.match(/([+-])(\d{2}):(\d{2})/);
  return (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m));
};
const tzOf = (date) => trip.TRIP_DAYS.find((d) => d.date === date)?.tz || ISRAEL_SUMMER;
// מתי האירוע מתחיל, באלפיות שנייה. השעה שבאירוע היא השעה המקומית של אותו יום
const startOf = (ev) => Date.parse(`${ev.date}T${ev.time}:00${tzOf(ev.date)}`);

// שומר שהתזכורת נשלחה. false אם כבר נשמרה קודם (גם אם שני תהליכים רצים יחד, רק אחד מצליח)
// בטיול שאינו ההפלגה המפתח מתחיל במזהה הטיול, כדי ששני טיולים באותם תאריכים לא יחסמו זה את זה
const claim = async (name) => {
  const id = currentTrip.id();
  const key = !id || currentTrip.isPrimary(id) ? name : `${id}:${name}`;
  try {
    await ReminderLog.create({ key });
    return true;
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
};

const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a) === String(b);
// אותם כללים כמו בדף הלו"ז (routes/events.js): מי שכבר לא רואה את האירוע לא מקבל עליו תזכורת
const canSee = (ev, user) => {
  if (ev.type === 'all') return true;
  if (sameId(ev.createdBy, user._id)) return true;
  if (ev.type === 'family') return Boolean(user.family) && ev.family === user.family;
  if (ev.type === 'custom') return ev.invitees.some((i) => sameId(i, user._id));
  return false;
};

const wants = (user, kind) => user.pushPrefs?.[kind] !== false;

// מי מקבל תזכורת: מי שאישר הגעה, ובאירוע אישי גם מי שיצר אותו
const recipientsOf = async (ev) => {
  const ids = ev.rsvps.filter((r) => r.status === 'yes').map((r) => String(r.user));
  if (ev.type === 'personal' && ev.createdBy) ids.push(String(ev.createdBy));
  if (!ids.length) return [];
  const users = await tripUsers({ _id: { $in: [...new Set(ids)] } }, { select: 'family pushPrefs' });
  return users.filter((u) => wants(u, 'reminders') && canSee(ev, u)).map((u) => u._id);
};

const reminderText = (ev, now) => {
  const minutes = Math.max(1, Math.round((startOf(ev) - now) / MINUTE));
  return {
    title: `⏰ בעוד ${minutes} דקות: ${ev.title}`,
    body: [`מתחיל ב-${ev.time}`, ev.location].filter(Boolean).join(' · '),
  };
};

// תזכורת כחצי שעה לפני אירוע עם שעה. אירוע שכבר התחיל לא מקבל תזכורת
// (למשל אם השרת היה רדום). send מוחלף בבדיקות
const sendEventReminders = async (now = Date.now(), send = notify) => {
  const dates = [-1, 0, 1].map((n) => new Date(now + n * DAY).toISOString().slice(0, 10));
  const events = await Event.find({ date: { $in: dates }, allDay: { $ne: true }, time: { $ne: '' } }).lean();
  let sent = 0;
  for (const ev of events) {
    const left = startOf(ev) - now;
    if (!(left > 0 && left <= LEAD + EVERY)) continue;
    const to = await recipientsOf(ev);
    if (!to.length) continue;
    // המפתח כולל את התאריך והשעה: אם האירוע הוזז, תישלח תזכורת לשעה החדשה
    if (!(await claim(`event:${ev._id}:${ev.date}T${ev.time}`))) continue;
    send({ to, ...reminderText(ev, now), url: `/schedule/${ev._id}`, ttl: Math.ceil(left / 1000) });
    sent += 1;
  }
  return sent;
};

// השעה המקומית עכשיו (בדקות מחצות) והתאריך המקומי, לפי אזור הזמן של יום בטיול
const localNow = (now, tz) => {
  const d = new Date(now + tzMinutes(tz) * MINUTE);
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
};

const morningText = (day) => {
  const lines = day.embark
    ? [`עולים לספינה עד ${day.boardBy}`, `ההפלגה יוצאת ב-${day.depart}`]
    : [`מגיעים ב-${day.arrive}`, `חוזרים לספינה עד ${day.boardBy}`, `יוצאים ב-${day.depart}`];
  return { title: `☀️ בוקר טוב! היום: ${placeOf(day)}`, body: lines.join(' · ') };
};

// סיכום בוקר אחד ביום, בימים שצריך בהם לעלות לספינה עד שעה מסוימת
const sendMorningSummary = async (now = Date.now(), send = notify) => {
  const day = trip.TRIP_DAYS.find((d) => d.boardBy && localNow(now, d.tz).date === d.date);
  if (!day) return false;
  const { minutes } = localNow(now, day.tz);
  if (minutes < MORNING_FROM || minutes >= MORNING_UNTIL) return false;
  const users = await tripUsers({ 'pushPrefs.morning': { $ne: false } }, { select: '_id' });
  if (!users.length) return false;
  if (!(await claim(`morning:${day.date}`))) return false;
  send({ to: users.map((u) => u._id), ...morningText(day), url: '/', ttl: 4 * 60 * 60 });
  return true;
};

// "חוזרים לספינה": בימי נמל ובעלייה לספינה, תזכורת למי שעוד לא סומן "על הספינה" (PortDay.aboard).
// remind: כמה דקות לפני שעת החזרה (boardBy) שולחים תזכורת. late: מתי מודיעים למנהלי המשפחה מי עוד לא סומן.
// בסנטוריני מוקדם יותר, כי התור לרכבל למטה והסירות לוקחים זמן (כמו planMargin באתר, tripDays.js)
const BACK_TIMES = {
  santorini: { remind: [150, 90], late: 60 },
  default: { remind: [90, 45], late: 20 },
};
const backTimesOf = (day) => BACK_TIMES[day.id] || BACK_TIMES.default;
// תזכורת נשלחת אם השעה שלה עברה לפני פחות מרבע שעה (למשל אם השרת היה רדום כמה דקות)
const BACK_WINDOW = 15 * MINUTE;

const boardByOf = (day) => Date.parse(`${day.date}T${day.boardBy}:00${day.tz}`);
const inWindow = (left, lead) => left > 0 && left <= lead * MINUTE && left > lead * MINUTE - BACK_WINDOW;

// כשהספינה בשעון אחר מהנמל (ShipClock), מבהירים שהשעה בהתראה היא השעה המקומית
const localNote = async (date) => ((await ShipClock.exists({ date, shift: { $ne: 0 } })) ? ' לפי השעה המקומית' : '');

const backText = (day, minutes, note) => {
  const place = placeOf(day);
  const title = day.embark
    ? `🚢 עולים לספינה עד ${day.boardBy}${note}`
    : `🚢 עוד ${minutes} דקות חוזרים לספינה (עד ${day.boardBy}${note})`;
  const lines = [];
  if (day.id === 'santorini') lines.push('התור לרכבל למטה והסירות לוקחים זמן.');
  lines.push(`כבר על הספינה? סמנו באתר "אני על הספינה" ולא תקבלו עוד תזכורת${day.embark ? '' : ` ב${place}`}.`);
  return { title, body: lines.join(' ') };
};

// מי עוד לא סומן על הספינה היום
const notAboard = async (date, users) => {
  const doc = await PortDay.findOne({ date }).select('aboard.user').lean();
  const aboard = new Set((doc?.aboard || []).map((a) => String(a.user)));
  return users.filter((u) => !aboard.has(String(u._id)));
};

// תזכורת לחזור לספינה, רק למי שעוד לא סומן. send מוחלף בבדיקות
// מנהל האתר יכול לכבות את התזכורות לחזור לספינה ואת ההתראות על מי שמאחר, לכולם (routes/admin.js).
// ברירת המחדל: פועל
const BACK_SWITCH = 'backAlerts';
const backAlertsOn = async () => (await AppSetting.findOne({ key: BACK_SWITCH }).lean())?.value?.on !== false;
const setBackAlerts = (on, by) => AppSetting.updateOne(
  { key: BACK_SWITCH },
  { value: { on, by: String(by), at: new Date() }, updatedAt: new Date() },
  { upsert: true },
);

const sendBackReminders = async (now = Date.now(), send = notify) => {
  const day = trip.TRIP_DAYS.find((d) => d.boardBy && localNow(now, d.tz).date === d.date);
  if (!day) return 0;
  const left = boardByOf(day) - now;
  const lead = backTimesOf(day).remind.find((m) => inWindow(left, m));
  if (!lead) return 0;
  if (!(await backAlertsOn())) return 0;
  const users = await tripUsers({ 'pushPrefs.back': { $ne: false } }, { select: '_id' });
  const to = (await notAboard(day.date, users)).map((u) => u._id);
  if (!to.length) return 0;
  if (!(await claim(`back:${day.date}:${lead}`))) return 0;
  const minutes = Math.max(1, Math.round(left / MINUTE));
  send({ to, ...backText(day, minutes, await localNote(day.date)), url: '/', ttl: Math.ceil(left / 1000) });
  return 1;
};

// סמוך לשעת החזרה: מנהלי כל משפחה מקבלים את שמות בני המשפחה שעוד לא סומנו על הספינה.
// במשפחה בלי מנהל, ההודעה הולכת לבני המשפחה שכבר על הספינה
const sendLateAlerts = async (now = Date.now(), send = notify) => {
  const day = trip.TRIP_DAYS.find((d) => d.boardBy && localNow(now, d.tz).date === d.date);
  if (!day) return 0;
  const left = boardByOf(day) - now;
  if (!inWindow(left, backTimesOf(day).late)) return 0;
  if (!(await backAlertsOn())) return 0;
  if (!(await claim(`late:${day.date}`))) return 0;

  const people = await tripUsers({ family: { $nin: [null, ''] } }, { select: 'firstName lastName email family isAdmin pushPrefs' });
  const missing = new Set((await notAboard(day.date, people)).map((u) => String(u._id)));
  const byFamily = new Map();
  for (const u of people) byFamily.set(u.family, [...(byFamily.get(u.family) || []), u]);

  const note = await localNote(day.date);
  let sent = 0;
  for (const members of byFamily.values()) {
    const late = members.filter((u) => missing.has(String(u._id)));
    if (!late.length) continue;
    const wanted = members.filter((u) => u.pushPrefs?.back !== false);
    const admins = wanted.filter(isAdminUser);
    const to = (admins.length ? admins : wanted.filter((u) => !missing.has(String(u._id)))).map((u) => u._id);
    if (!to.length) continue;
    const minutes = Math.max(1, Math.round(left / MINUTE));
    send({
      to,
      title: `⚠️ עוד לא סומנו על הספינה: ${late.map((u) => u.firstName).join(', ')}`,
      body: `חוזרים עד ${day.boardBy}${note}, בעוד ${minutes} דקות. אולי כדאי להתקשר אליהם.`,
      url: '/',
      ttl: Math.ceil(left / 1000),
    });
    sent += 1;
  }
  return sent;
};

// בודקים כשהשרת עולה ואחר כך כל 5 דקות, לכל טיול בנפרד (utils/tripJobs.js).
// ההתראות נשלחות מהשרת, ולכן לא נוגעות במצב בלי אינטרנט באתר
const startEventReminders = () => {
  const run = () => forEachTrip(() => Promise.all([sendEventReminders(), sendMorningSummary(), sendBackReminders(), sendLateAlerts()]))
    .catch((err) => console.error('Event reminders failed', err));
  run();
  setInterval(run, EVERY).unref();
};

module.exports = {
  sendEventReminders, sendMorningSummary, sendBackReminders, sendLateAlerts, startEventReminders, startOf, LEAD,
  backAlertsOn, setBackAlerts,
};
