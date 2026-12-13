const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const Trip = require('../models/Trip');
const Family = require('../models/Family');
const Event = require('../models/Event');
const Task = require('../models/Task');
const Cabin = require('../models/Cabin');
const PortDay = require('../models/PortDay');
const currentTrip = require('../utils/currentTrip');
const trip = require('../utils/trip');
const { migrateToTrips } = require('../utils/tripMigration');
const { importTripData } = require('../utils/tripData');
const fileTrip = require('../utils/tripSchedule.json');

// הטיול כיחידה במסד: לפני המעבר השרת עובד מהקובץ, המעבר יוצר את ההפלגה כטיול הראשון ומשייך אליה
// את כל הנתונים, אפשר להריץ אותו שוב, ואחריו כל נתון חדש שייך לטיול. הבדיקות רצות לפי הסדר

test('לפני המעבר: אין טיול במסד, והשרת עובד מהקובץ כמו קודם', async () => {
  assert.equal(await Trip.countDocuments(), 0);
  await currentTrip.load();
  assert.equal(currentTrip.id(), null);
  assert.deepEqual(trip.TRIP_DAYS.map((d) => d.date), fileTrip.days.map((d) => d.date));

  const user = await signUp();
  assert.equal((await api().get('/api/trip')).status, 401);
  const res = await user.as('get', '/api/trip');
  assert.equal(res.status, 200);
  assert.equal(res.body.trip.slug, 'odyssey-2027');
  assert.equal(res.body.trip.version, 'file');
  assert.equal(res.body.trip.days.length, fileTrip.days.length);
  assert.equal(res.body.trip.days.find((d) => d.id === 'santorini').boardBy, '22:30');
});

test('בדיקה בלבד (בלי apply) לא משנה את המסד', async () => {
  const report = await migrateToTrips();
  assert.equal(report.apply, false);
  assert.equal(report.trip.existed, false);
  assert.equal(report.trip.created, false);
  assert.equal(await Trip.countDocuments(), 0);
  assert.ok(report.collections.Family.withoutTrip > 0);
  assert.equal(await Family.countDocuments({ trip: { $ne: null } }), 0);
});

test('המעבר יוצר את ההפלגה כטיול ראשי ומשייך אליה את כל הנתונים הקיימים', async () => {
  const families = await Family.countDocuments();
  const events = await Event.countDocuments();
  const report = await migrateToTrips({ apply: true });
  assert.equal(report.trip.created, true);
  assert.equal(report.trip.primary, true);

  const saved = await Trip.findOne({ slug: 'odyssey-2027' }).lean();
  assert.equal(saved.primary, true);
  assert.equal(saved.kind, 'cruise');
  assert.equal(saved.days.length, fileTrip.days.length);
  assert.deepEqual(saved.days.map((d) => d.id), fileTrip.days.map((d) => d.id));
  assert.equal(saved.systemTasks.length, fileTrip.systemTasks.length);

  assert.equal(report.collections.Family.updated, families);
  assert.equal(report.collections.Event.updated, events);
  for (const c of Object.values(report.collections)) assert.equal(c.leftWithoutTrip, 0);
  assert.equal(await Family.countDocuments({ trip: saved._id }), families);
});

test('הרצה שנייה של המעבר לא יוצרת טיול נוסף ולא משנה כלום', async () => {
  const before = await Trip.findOne().lean();
  const report = await migrateToTrips({ apply: true });
  assert.equal(report.trip.existed, true);
  assert.equal(report.trip.created, false);
  assert.equal(await Trip.countDocuments(), 1);
  for (const c of Object.values(report.collections)) assert.equal(c.updated, 0);
  const after = await Trip.findOne().lean();
  assert.equal(String(after.updatedAt), String(before.updatedAt));
});

test('אחרי המעבר השרת טוען את הטיול מהמסד, והתאריכים והטווחים זהים לקודם', async () => {
  const fromFile = { range: trip.TRIP_RANGE, ports: trip.PORT_DAYS, plan: trip.PLAN_DAYS, tasks: trip.SYSTEM_TASKS, events: trip.SYSTEM_EVENTS };
  await currentTrip.load();
  const saved = await Trip.findOne().lean();
  assert.equal(currentTrip.id(), String(saved._id));
  assert.deepEqual(
    { range: trip.TRIP_RANGE, ports: trip.PORT_DAYS, plan: trip.PLAN_DAYS, tasks: trip.SYSTEM_TASKS, events: trip.SYSTEM_EVENTS },
    fromFile,
  );
  const user = await signUp();
  const res = await user.as('get', '/api/trip');
  assert.equal(res.body.trip.id, String(saved._id));
  assert.notEqual(res.body.trip.version, 'file');
});

test('נתונים חדשים שייכים לטיול: יצירה, upsert ו-bulkWrite', async () => {
  const tripId = currentTrip.id();
  const user = await signUp();

  // יצירה רגילה (save) דרך נתיב
  const created = await user.as('post', '/api/tasks').send({ title: 'משימה חדשה', due: '2027-08-01' });
  assert.ok(created.status < 300, JSON.stringify(created.body));
  const task = await Task.findOne({ title: 'משימה חדשה' }).lean();
  assert.equal(String(task.trip), tripId);

  // upsert (טעינת נתוני הטיול)
  await importTripData({ families: [{ key: 'gil', label: 'משפחת גיל' }], cabins: [{ number: '15001', type: 'interior' }] });
  assert.equal(String((await Family.findOne({ key: 'gil' }).lean()).trip), tripId);
  assert.equal(String((await Cabin.findOne({ number: '15001' }).lean()).trip), tripId);

  // bulkWrite עם upsert (האירועים הקבועים)
  await Event.deleteOne({ systemKey: 'cruise-start' });
  await require('../routes/events').seedSystemEvents();
  assert.equal(String((await Event.findOne({ systemKey: 'cruise-start' }).lean()).trip), tripId);

  // נתיב שעושה upsert
  const day = trip.PORT_DAYS[1];
  const meeting = await user.as('put', `/api/port-day/${day}/meeting`).send({ place: 'ליד הספינה', time: '' });
  assert.equal(meeting.status, 200);
  assert.equal(String((await PortDay.findOne({ date: day }).lean()).trip), tripId);
});

test('נתון שנוצר בלי טיול (בזמן המעבר) משויך לטיול כשהשרת טוען אותו', async () => {
  await Family.collection.insertOne({ key: 'late', label: 'משפחה מאוחרת', lastNames: [], createdAt: new Date() });
  currentTrip.reset();
  await currentTrip.load();
  assert.equal(String((await Family.findOne({ key: 'late' }).lean()).trip), currentTrip.id());
});

test('שינוי בטיול במסד נכנס בטעינה הבאה, וטיול לא תקין לא נטען', async () => {
  const before = trip.PORT_DAYS;
  await Trip.updateOne({ primary: true, 'days.id': 'santorini' }, { $set: { 'days.$.boardBy': '21:30' } });
  await currentTrip.load();
  assert.equal(trip.dayById('santorini').boardBy, '21:30');
  assert.deepEqual(trip.PORT_DAYS, before);

  // שעת חזרה אחרי ההפלגה: הטיול לא נטען והשרת נשאר עם הגרסה הקודמת
  await Trip.updateOne({ primary: true, 'days.id': 'santorini' }, { $set: { 'days.$.boardBy': '23:30' } });
  const errors = console.error;
  console.error = () => {};
  try {
    await currentTrip.load();
  } finally {
    console.error = errors;
  }
  assert.equal(trip.dayById('santorini').boardBy, '21:30');
});
