const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const Event = require('../models/Event');
const User = require('../models/User');
const ReminderLog = require('../models/ReminderLog');
const PortDay = require('../models/PortDay');
const ShipClock = require('../models/ShipClock');
const AppSetting = require('../models/AppSetting');
const {
  sendEventReminders, sendMorningSummary, sendBackReminders, sendLateAlerts, startOf, setBackAlerts,
} = require('../utils/eventReminders');

// כל הנתונים כאן מומצאים. ההתראות לא נשלחות באמת: send נאסף לרשימה
const collect = () => {
  const sent = [];
  const send = (msg) => sent.push({ ...msg, to: (msg.to || []).map(String) });
  return { sent, send };
};
const MINUTE = 60 * 1000;

beforeEach(async () => {
  await Event.deleteMany({ systemKey: { $exists: false } });
  await ReminderLog.deleteMany({});
  await PortDay.deleteMany({});
  await ShipClock.deleteMany({});
  await AppSetting.deleteMany({});
});

const makeEvent = (fields) => Event.create({
  title: 'ארוחת ערב', type: 'all', date: '2027-08-17', time: '19:30', ...fields,
});

test('event times follow the local time zone of that trip day', () => {
  // סנטוריני: +03:00
  assert.equal(startOf({ date: '2027-08-17', time: '19:30' }), Date.parse('2027-08-17T16:30:00Z'));
  // נאפולי: +02:00
  assert.equal(startOf({ date: '2027-08-21', time: '10:00' }), Date.parse('2027-08-21T08:00:00Z'));
  // לפני הטיול: שעון ישראל בקיץ
  assert.equal(startOf({ date: '2027-07-01', time: '20:00' }), Date.parse('2027-07-01T17:00:00Z'));
});

test('a reminder goes about 30 minutes before, only to people who said yes, and only once', async () => {
  const yes = await signUp({ firstName: 'דנה' });
  const maybe = await signUp({ firstName: 'יוני' });
  const ev = await makeEvent({
    location: 'מסעדה בפירה',
    rsvps: [{ user: yes.user.id, status: 'yes' }, { user: maybe.user.id, status: 'maybe' }],
  });
  const start = startOf(ev);

  const early = collect();
  assert.equal(await sendEventReminders(start - 60 * MINUTE, early.send), 0);

  const { sent, send } = collect();
  assert.equal(await sendEventReminders(start - 28 * MINUTE, send), 1);
  assert.deepEqual(sent[0].to, [yes.user.id]);
  assert.match(sent[0].title, /בעוד 28 דקות: ארוחת ערב/);
  assert.match(sent[0].body, /19:30 · מסעדה בפירה/);
  assert.equal(sent[0].url, `/schedule/${ev._id}`);

  // הבדיקה הבאה (5 דקות אחר כך) לא שולחת שוב
  const again = collect();
  assert.equal(await sendEventReminders(start - 23 * MINUTE, again.send), 0);
});

test('no reminder after the event started, for all-day events, or when nobody said yes', async () => {
  const yes = await signUp();
  const started = await makeEvent({ rsvps: [{ user: yes.user.id, status: 'yes' }] });
  await makeEvent({ title: 'כל היום', allDay: true, time: '', rsvps: [{ user: yes.user.id, status: 'yes' }] });
  await makeEvent({ title: 'בלי אישורים', time: '19:40' });

  const { sent, send } = collect();
  await sendEventReminders(startOf(started) + MINUTE, send);
  assert.equal(sent.length, 0);
});

test('a moved event gets a new reminder for its new time', async () => {
  const yes = await signUp();
  const ev = await makeEvent({ rsvps: [{ user: yes.user.id, status: 'yes' }] });
  const first = collect();
  await sendEventReminders(startOf(ev) - 20 * MINUTE, first.send);
  assert.equal(first.sent.length, 1);

  await Event.updateOne({ _id: ev._id }, { time: '21:00' });
  const moved = await Event.findById(ev._id).lean();
  const second = collect();
  await sendEventReminders(startOf(moved) - 20 * MINUTE, second.send);
  assert.equal(second.sent.length, 1);
});

test('people who can no longer see the event, or turned reminders off, are skipped', async () => {
  const inFamily = await signUp();
  const left = await signUp();
  const quiet = await signUp();
  await User.updateMany({ _id: { $in: [inFamily.user.id, quiet.user.id] } }, { family: 'alon' });
  await User.updateOne({ _id: left.user.id }, { family: 'barak' });
  await User.updateOne({ _id: quiet.user.id }, { 'pushPrefs.reminders': false });
  const ev = await makeEvent({
    type: 'family',
    family: 'alon',
    rsvps: ['yes', 'yes', 'yes'].map((status, i) => ({ user: [inFamily, left, quiet][i].user.id, status })),
  });

  const { sent, send } = collect();
  await sendEventReminders(startOf(ev) - 15 * MINUTE, send);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [inFamily.user.id]);
});

test('a personal event reminds the person who created it', async () => {
  const me = await signUp();
  const ev = await makeEvent({ type: 'personal', createdBy: me.user.id, title: 'ספא' });
  const { sent, send } = collect();
  await sendEventReminders(startOf(ev) - 10 * MINUTE, send);
  assert.deepEqual(sent[0]?.to, [me.user.id]);
});

test('the morning summary goes once on a port day, in the morning local time', async () => {
  const me = await signUp();
  const off = await signUp();
  await User.updateOne({ _id: off.user.id }, { 'pushPrefs.morning': false });

  // סנטוריני (+03:00): 05:00 מוקדם מדי, 08:00 כן, ואחר כך לא שוב
  const tooEarly = collect();
  assert.equal(await sendMorningSummary(Date.parse('2027-08-17T05:00:00+03:00'), tooEarly.send), false);

  const { sent, send } = collect();
  assert.equal(await sendMorningSummary(Date.parse('2027-08-17T08:00:00+03:00'), send), true);
  assert.match(sent[0].title, /סנטוריני/);
  assert.match(sent[0].body, /מגיעים ב-09:00 · חוזרים לספינה עד 22:30 · יוצאים ב-23:00/);
  assert.ok(sent[0].to.includes(me.user.id));
  assert.ok(!sent[0].to.includes(off.user.id));

  const again = collect();
  assert.equal(await sendMorningSummary(Date.parse('2027-08-17T08:05:00+03:00'), again.send), false);

  // יום בים: אין סיכום
  const sea = collect();
  assert.equal(await sendMorningSummary(Date.parse('2027-08-16T08:00:00+03:00'), sea.send), false);
});

test('each person can turn reminders and the morning summary on and off', async () => {
  const me = await signUp();
  const first = await me.as('get', '/api/push/prefs');
  assert.deepEqual(first.body, { reminders: true, morning: true, back: true });

  const res = await me.as('put', '/api/push/prefs').send({ morning: false });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { reminders: true, morning: false, back: true });

  const bad = await me.as('put', '/api/push/prefs').send({ reminders: 'no' });
  assert.equal(bad.status, 400);

  const anon = await api().get('/api/push/prefs');
  assert.equal(anon.status, 401);
});

// מיקונוס (+03:00): חוזרים לספינה עד 16:30
const MYKONOS_BACK = Date.parse('2027-08-19T16:30:00+03:00');
const markAboard = (date, ...people) => PortDay.updateOne(
  { date },
  { $push: { aboard: { $each: people.map((p) => ({ user: p.user.id, by: 'בדיקה' })) } } },
  { upsert: true },
);

test('back-to-ship reminders go 90 and 45 minutes before, only to people not marked aboard, once each', async () => {
  const late = await signUp({ firstName: 'מאחר' });
  const back = await signUp({ firstName: 'חזר' });
  const off = await signUp({ firstName: 'כבוי' });
  await User.updateOne({ _id: off.user.id }, { 'pushPrefs.back': false });
  await markAboard('2027-08-19', back);

  const early = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK - 120 * MINUTE, early.send), 0);

  const first = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK - 88 * MINUTE, first.send), 1);
  assert.ok(first.sent[0].to.includes(late.user.id));
  assert.ok(!first.sent[0].to.includes(back.user.id));
  assert.ok(!first.sent[0].to.includes(off.user.id));
  assert.match(first.sent[0].title, /עוד 88 דקות חוזרים לספינה \(עד 16:30\)/);
  assert.match(first.sent[0].body, /אני על הספינה/);

  const again = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK - 83 * MINUTE, again.send), 0);

  // מי שסימן בינתיים לא מקבל את התזכורת השנייה
  await markAboard('2027-08-19', late);
  const second = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK - 44 * MINUTE, second.send), 1);
  assert.ok(!second.sent[0].to.includes(late.user.id));

  // אחרי שעת החזרה ובימים בים: כלום
  const after = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK + MINUTE, after.send), 0);
  const sea = collect();
  assert.equal(await sendBackReminders(Date.parse('2027-08-16T12:00:00+03:00'), sea.send), 0);
});

test('Santorini reminds earlier because of the cable car, and a ship clock change adds "local time"', async () => {
  await signUp();
  await ShipClock.create({ date: '2027-08-17', shift: 1 });
  const santoriniBack = Date.parse('2027-08-17T22:30:00+03:00');
  const { sent, send } = collect();
  assert.equal(await sendBackReminders(santoriniBack - 150 * MINUTE, send), 1);
  assert.match(sent[0].title, /לפי השעה המקומית/);
  assert.match(sent[0].body, /רכבל/);
});

test('near all-aboard time, family admins hear who in their family is not marked aboard', async () => {
  const mom = await signUp({ firstName: 'אמא' });
  const kid = await signUp({ firstName: 'ילד' });
  const dad = await signUp({ firstName: 'אבא' });
  const other = await signUp({ firstName: 'שכן' });
  // משפחות נפרדות לבדיקה הזו, כדי שמשתמשים מבדיקות קודמות לא ייכנסו
  await User.updateMany({ _id: { $in: [mom.user.id, kid.user.id, dad.user.id] } }, { family: 'late-a' });
  await User.updateOne({ _id: mom.user.id }, { isAdmin: true });
  await User.updateMany({ _id: other.user.id }, { family: 'late-b' });
  await markAboard('2027-08-19', mom, dad, other);

  const early = collect();
  assert.equal(await sendLateAlerts(MYKONOS_BACK - 40 * MINUTE, early.send), 0);

  const { sent, send } = collect();
  await sendLateAlerts(MYKONOS_BACK - 18 * MINUTE, send);
  const forA = sent.filter((m) => m.to.includes(mom.user.id));
  assert.equal(forA.length, 1);
  assert.deepEqual(forA[0].to, [mom.user.id]);
  assert.match(forA[0].title, /עוד לא סומנו על הספינה: ילד$/);
  assert.match(forA[0].body, /16:30/);
  // במשפחה שכולם על הספינה אין הודעה
  assert.ok(!sent.some((m) => m.to.includes(other.user.id)));

  const again = collect();
  assert.equal(await sendLateAlerts(MYKONOS_BACK - 13 * MINUTE, again.send), 0);
});

test('a family without an admin warns the members already aboard', async () => {
  const a = await signUp({ firstName: 'רון' });
  const b = await signUp({ firstName: 'גל' });
  await User.updateMany({ _id: { $in: [a.user.id, b.user.id] } }, { family: 'late-c', isAdmin: false });
  const { sent, send } = collect();
  // יום אחר מהבדיקה הקודמת (נאפולי, +02:00), כי כל יום נשלח פעם אחת
  await markAboard('2027-08-21', a);
  await sendLateAlerts(Date.parse('2027-08-21T17:30:00+02:00') - 15 * MINUTE, send);
  const forC = sent.find((m) => m.to.includes(a.user.id));
  assert.ok(forC);
  assert.deepEqual(forC.to, [a.user.id]);
  assert.match(forC.title, /גל/);
});

test('when the site admin turns back-to-ship alerts off, no reminders or late alerts go out, and on brings them back', async () => {
  const me = await signUp({ firstName: 'שוקי' });
  const kid = await signUp({ firstName: 'נועם' });
  await User.updateMany({ _id: { $in: [me.user.id, kid.user.id] } }, { family: 'late-d' });
  await User.updateOne({ _id: me.user.id }, { isAdmin: true });
  await markAboard('2027-08-19', me);

  await setBackAlerts(false, me.user.id);
  const off = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK - 88 * MINUTE, off.send), 0);
  await sendLateAlerts(MYKONOS_BACK - 18 * MINUTE, off.send);
  assert.equal(off.sent.length, 0);

  await setBackAlerts(true, me.user.id);
  const on = collect();
  assert.equal(await sendBackReminders(MYKONOS_BACK - 44 * MINUTE, on.send), 1);
  await sendLateAlerts(MYKONOS_BACK - 18 * MINUTE, on.send);
  assert.ok(on.sent.some((m) => m.to.includes(me.user.id) && /נועם/.test(m.title)));
});
