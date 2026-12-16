const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { api, signUp } = require('./helpers');
const Trip = require('../models/Trip');
const User = require('../models/User');
const Task = require('../models/Task');
const Cabin = require('../models/Cabin');
const TripMember = require('../models/TripMember');
const currentTrip = require('../utils/currentTrip');
const { migrateToTrips } = require('../utils/tripMigration');
const { migrateMembers } = require('../utils/memberMigration');

// חברות בטיולים: לכל טיול קוד הזמנה ומנהלים משלו, אדם אחד יכול להיות בכמה טיולים,
// ואף אחד לא רואה נתונים של טיול שהוא לא חבר בו (השרת בודק). הקוד הישן של ההפלגה ממשיך לעבוד.
// הבדיקות רצות לפי הסדר

const northTrip = {
  name: 'טיול לצפון',
  kind: 'land',
  days: [
    { date: '2028-04-10', tz: '+03:00', place: 'צפת' },
    { date: '2028-04-11', tz: '+03:00', place: 'הגליל' },
  ],
};

const login = async (email, password = 'secret123') => {
  const res = await api().post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const as = (method, url) => api()[method](url).set('Authorization', `Bearer ${res.body.token}`);
  return { ...res.body, as };
};

let boss;
let cruiseId;
let north;
let northCode;
let cruiser;
let veteran;

test('לפני הכול: ההפלגה עוברת למסד, ונוסע ותיק מקבל חברות בסקריפט המעבר', async () => {
  await migrateToTrips({ apply: true });
  await currentTrip.load();
  cruiseId = currentTrip.id();
  assert.ok(cruiseId);

  // נוסע שנרשם לפני החברויות: הפרטים שלו שמורים אצלו
  await User.create({
    firstName: 'ותיק', lastName: 'אלון', email: 'veteran@test.com', password: await bcrypt.hash('secret123', 4),
    family: 'alon', cabinNumber: '9001', isAdmin: true,
  });
  await migrateMembers({ apply: true });
  veteran = await login('veteran@test.com');
  assert.equal(veteran.user.family, 'alon');
  assert.equal(veteran.user.cabinNumber, '9001');
  assert.equal(veteran.user.isAdmin, true);
  assert.equal(veteran.user.tripId, cruiseId);
  assert.equal(veteran.user.trips.length, 1);
  assert.equal(veteran.user.trips[0].primary, true);
  assert.equal(await TripMember.countDocuments({ user: veteran.user.id }), 1);
});

test('הרשמה עם הקוד הישן של ההפלגה: חבר בהפלגה בלבד', async () => {
  cruiser = await signUp({ firstName: 'שי', lastName: 'הפלגה' });
  assert.equal(cruiser.user.tripId, cruiseId);
  assert.deepEqual(cruiser.user.trips.map((t) => t.id), [cruiseId]);
  const members = await TripMember.find({ user: cruiser.user.id }).lean();
  assert.equal(members.length, 1);
  assert.equal(String(members[0].trip), cruiseId);
  // המשפחה והחדר שמורים בחברות, לא אצל המשתמש
  assert.equal((await User.findById(cruiser.user.id).lean()).family, null);
});

test('מי שיוצר טיול נעשה מנהל הטיול, והטיול מקבל קוד הזמנה משלו', async () => {
  boss = await signUp({ email: 'admin@test.com', firstName: 'מנהל', lastName: 'ראשי' });
  const res = await boss.as('post', '/api/admin/trips').send(northTrip);
  assert.equal(res.status, 201);
  north = res.body.trip.id;

  const saved = await Trip.findById(north).lean();
  assert.match(saved.inviteCode, /^[a-z2-9]{10}$/);
  northCode = saved.inviteCode;
  const member = await TripMember.findOne({ trip: north, user: boss.user.id }).lean();
  assert.equal(member.role, 'admin');

  const mine = await boss.as('get', '/api/trips');
  assert.equal(mine.status, 200);
  const byId = Object.fromEntries(mine.body.trips.map((t) => [t.id, t]));
  assert.ok(byId[cruiseId] && byId[north]);
  assert.equal(byId[north].inviteCode, northCode);
  assert.equal(byId[north].admin, true);
  // ההפלגה נשארת ברירת המחדל
  assert.equal(mine.body.current, cruiseId);

  // הימים של כל טיול, ואיזה מהם הטיול הראשי (האתר שומר כל טיול אחר בנפרד במכשיר)
  const shownCruise = await boss.as('get', '/api/trip');
  assert.equal(String(shownCruise.body.trip.id), cruiseId);
  assert.equal(shownCruise.body.trip.primary, true);
  const shownNorth = await boss.as('get', `/api/trip?trip=${north}`);
  assert.equal(String(shownNorth.body.trip.id), north);
  assert.equal(shownNorth.body.trip.primary, false);
  assert.equal(shownNorth.body.trip.name, northTrip.name);
});

test('נתונים של טיול אחד לא מגיעים לטיול אחר, ומי שלא חבר מקבל 403', async () => {
  const created = await boss.as('post', `/api/tasks?trip=${north}`).send({ title: 'לקנות מפות', due: '2028-04-01' });
  assert.ok(created.status < 300, JSON.stringify(created.body));
  assert.equal(String((await Task.findOne({ title: 'לקנות מפות' }).lean()).trip), north);

  const inCruise = await cruiser.as('get', '/api/tasks');
  assert.equal(inCruise.status, 200);
  assert.ok(!inCruise.body.tasks.some((t) => t.title === 'לקנות מפות'));

  for (const req of [cruiser.as('get', `/api/tasks?trip=${north}`), cruiser.as('get', '/api/tasks').set('X-Trip', north)]) {
    const denied = await req;
    assert.equal(denied.status, 403);
    assert.equal(denied.body.code, 'TRIP_ACCESS');
  }
  // מזהה לא תקין או של טיול שלא קיים: אותה תשובה
  assert.equal((await cruiser.as('get', '/api/tasks?trip=nope')).status, 403);
  assert.equal((await cruiser.as('get', '/api/tasks?trip=64b000000000000000000000')).status, 403);

  // המשימות של ההפלגה לא מופיעות בטיול לצפון
  const inNorth = await boss.as('get', `/api/tasks?trip=${north}`);
  assert.deepEqual(inNorth.body.tasks.map((t) => t.title), ['לקנות מפות']);
});

let walker;
test('הרשמה עם הקוד של הטיול: חבר רק בטיול הזה', async () => {
  const email = 'walker@test.com';
  const reg = await api().post('/api/auth/register').send({
    firstName: 'נוי', lastName: 'צפון', email, password: 'secret123', inviteCode: ` ${northCode.toUpperCase()} `,
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  walker = await login(email);
  assert.equal(walker.user.tripId, north);
  assert.deepEqual(walker.user.trips.map((t) => t.id), [north]);
  assert.equal(walker.user.inviteCode, null);

  const tasks = await walker.as('get', '/api/tasks');
  assert.deepEqual(tasks.body.tasks.map((t) => t.title), ['לקנות מפות']);
  const cruise = await walker.as('get', `/api/tasks?trip=${cruiseId}`);
  assert.equal(cruise.status, 403);

  // רשימת האנשים בטיול: רק חברי הטיול
  const people = await walker.as('get', '/api/events/people');
  const names = people.body.people.map((p) => p.name).sort();
  assert.deepEqual(names, ['מנהל ראשי', 'נוי צפון']);
  // אי אפשר להקצות משימה למי שלא בטיול
  const foreign = await walker.as('post', '/api/tasks').send({ title: 'x', due: '2028-04-02', assignee: cruiser.user.id });
  assert.equal(foreign.status, 400);
});

test('מייל שכבר רשום לא נרשם שוב, וקוד שגוי לא פותח הרשמה', async () => {
  const again = await api().post('/api/auth/register').send({
    firstName: 'שי', lastName: 'הפלגה', email: cruiser.email, password: 'secret123', inviteCode: northCode,
  });
  assert.equal(again.status, 400);
  const wrong = await api().post('/api/auth/register').send({
    firstName: 'א', lastName: 'ב', email: 'nobody@test.com', password: 'secret123', inviteCode: 'wrong-code',
  });
  assert.equal(wrong.status, 403);
});

test('משתמש קיים מצטרף לטיול נוסף עם הקוד, ועובר ביניהם', async () => {
  const bad = await cruiser.as('post', '/api/trips/join').send({ code: 'not-a-code' });
  assert.equal(bad.status, 404);

  const joined = await cruiser.as('post', '/api/trips/join').send({ code: northCode });
  assert.equal(joined.status, 201);
  assert.equal(joined.body.trip.id, north);
  const twice = await cruiser.as('post', '/api/trips/join').send({ code: northCode });
  assert.equal(twice.status, 200);
  assert.equal(twice.body.added, false);

  const me = await cruiser.as('get', '/api/auth/me');
  assert.equal(me.body.user.tripId, cruiseId);
  assert.deepEqual(me.body.user.trips.map((t) => t.id).sort(), [cruiseId, north].sort());
  const inNorth = await cruiser.as('get', `/api/auth/me?trip=${north}`);
  assert.equal(inNorth.body.user.tripId, north);
  const tasks = await cruiser.as('get', `/api/tasks?trip=${north}`);
  assert.equal(tasks.status, 200);
  assert.ok(tasks.body.tasks.some((t) => t.title === 'לקנות מפות'));

  // נוסע ותיק שמצטרף לטיול נוסף: החברות שלו בהפלגה נשארת עם הפרטים שהיו לו
  assert.equal((await veteran.as('post', '/api/trips/join').send({ code: northCode })).status, 201);
  const old = await TripMember.findOne({ user: veteran.user.id, trip: cruiseId }).lean();
  assert.equal(old.family, 'alon');
  assert.equal(old.cabinNumber, '9001');
  assert.equal(old.isAdmin, true);
  const vet = await veteran.as('get', '/api/auth/me');
  assert.equal(vet.body.user.family, 'alon');
  assert.equal(vet.body.user.trips.length, 2);
});

test('הרשימה האישית נפרדת בכל טיול', async () => {
  const items = [{ text: 'נעלי הליכה', done: false }];
  assert.equal((await cruiser.as('put', `/api/personal-checklist?trip=${north}`).send({ items })).status, 200);
  const inNorth = await cruiser.as('get', `/api/personal-checklist?trip=${north}`);
  assert.deepEqual(inNorth.body.items.map((i) => i.text), ['נעלי הליכה']);
  const inCruise = await cruiser.as('get', '/api/personal-checklist');
  assert.equal(inCruise.body.isDefault, true);
});

test('רק מנהלי הטיול מחליפים את קוד ההזמנה, והקוד הקודם מפסיק לעבוד', async () => {
  const denied = await walker.as('post', '/api/trips/invite');
  assert.equal(denied.status, 403);
  // מנהל האתר בטיול לצפון (מנהל הטיול)
  const res = await boss.as('post', `/api/trips/invite?trip=${north}`);
  assert.equal(res.status, 200);
  assert.notEqual(res.body.inviteCode, northCode);
  const oldCode = northCode;
  northCode = res.body.inviteCode;

  const stale = await api().post('/api/auth/register').send({
    firstName: 'א', lastName: 'ב', email: 'late@test.com', password: 'secret123', inviteCode: oldCode,
  });
  assert.equal(stale.status, 403);
  const fresh = await api().post('/api/auth/register').send({
    firstName: 'א', lastName: 'ב', email: 'late@test.com', password: 'secret123', inviteCode: northCode,
  });
  assert.equal(fresh.status, 201);
});

test('מנהל הטיול רואה את קוד ההזמנה של הטיול ויכול למנות מנהל נוסף', async () => {
  const me = await boss.as('get', `/api/auth/me?trip=${north}`);
  assert.equal(me.body.user.inviteCode, northCode);
  assert.equal(me.body.user.isTripAdmin, true);
  // בהפלגה מוצג הקוד הישן
  const cruise = await boss.as('get', '/api/auth/me');
  assert.equal(cruise.body.user.inviteCode, 'Odyssey2027');

  const promote = await boss.as('patch', `/api/admin/users/${walker.user.id}?trip=${north}`).send({ tripAdmin: true });
  assert.equal(promote.status, 200, JSON.stringify(promote.body));
  const walkerMe = await walker.as('get', '/api/auth/me');
  assert.equal(walkerMe.body.user.isTripAdmin, true);
  assert.equal(walkerMe.body.user.inviteCode, northCode);
  // מנהל טיול אחד לא מנהל טיול אחר
  const cruiseMember = await TripMember.findOne({ user: cruiser.user.id, trip: cruiseId }).lean();
  assert.notEqual(cruiseMember.role, 'admin');
});

test('הסרה מטיול אחד משאירה את המשתמש בטיול האחר', async () => {
  const res = await boss.as('delete', `/api/admin/users/${cruiser.user.id}?trip=${north}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.removedFromTrip, true);
  assert.ok(await User.exists({ _id: cruiser.user.id }));

  const again = await login(cruiser.email);
  assert.deepEqual(again.user.trips.map((t) => t.id), [cruiseId]);
  assert.equal((await again.as('get', `/api/tasks?trip=${north}`)).status, 403);
});

test('סקריפט המעבר: נוסעים ותיקים נעשים חברים בהפלגה, ואפשר להריץ שוב', async () => {
  await User.create({
    firstName: 'עוד', lastName: 'ותיק', email: 'veteran2@test.com', password: await bcrypt.hash('secret123', 4),
    family: 'alon', cabinNumber: '9002',
  });
  // אינדקס ייחודי ישן (מספר חדר ייחודי בכל המסד), כמו במסד האמיתי
  await Cabin.collection.createIndex({ number: 1 }, { unique: true, name: 'number_1' });

  const dry = await migrateMembers();
  assert.equal(dry.apply, false);
  assert.equal(dry.withoutMembership, 1);
  assert.equal(dry.indexes.Cabin.legacy, true);
  assert.equal(await TripMember.countDocuments({ user: (await User.findOne({ email: 'veteran2@test.com' }))._id }), 0);

  const report = await migrateMembers({ apply: true });
  assert.equal(report.created, 1);
  assert.equal(report.indexes.Cabin.dropped, true);
  const member = await TripMember.findOne({ trip: cruiseId, user: (await User.findOne({ email: 'veteran2@test.com' }))._id }).lean();
  assert.equal(member.family, 'alon');
  assert.equal(member.cabinNumber, '9002');
  const names = (await Cabin.collection.indexes()).map((i) => i.name);
  assert.ok(!names.includes('number_1'));
  assert.ok(names.includes('trip_1_number_1'));

  const second = await migrateMembers({ apply: true });
  assert.equal(second.withoutMembership, 0);
  assert.equal(second.created, 0);
  assert.equal(second.indexes.Cabin.legacy, false);

  // אחרי המעבר הכול ממשיך לעבוד כמו קודם
  const vet2 = await login('veteran2@test.com');
  assert.equal(vet2.user.family, 'alon');
  assert.equal(vet2.user.tripId, cruiseId);
});
