const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const TripMember = require('../models/TripMember');
const Family = require('../models/Family');
const currentTrip = require('../utils/currentTrip');
const { migrateToTrips } = require('../utils/tripMigration');

// קישור הזמנה לכל משפחה (routes/admin.js, utils/members.js): מי שנרשם או מצטרף עם הקוד של המשפחה
// נכנס ישר אליה, בלי ניחוש לפי שם המשפחה. מנהל הטיול שולח לכל משפחה, ומנהל משפחה רק לשלו.
// הבדיקות רצות לפי הסדר

const northTrip = {
  name: 'טיול לצפון',
  kind: 'land',
  days: [
    { date: '2028-04-10', tz: '+03:00', place: 'צפת' },
    { date: '2028-04-11', tz: '+03:00', place: 'הגליל' },
  ],
};

let owner;
let north;
let levi;
let leviCode;

test('לפני הכול: ההפלגה במסד, וטיול חדש עם משפחה', async () => {
  await migrateToTrips({ apply: true });
  await currentTrip.load();
  owner = await signUp({ firstName: 'מארגנת', lastName: 'טיולים' });
  const res = await owner.as('post', '/api/admin/trips').send(northTrip);
  assert.equal(res.status, 201);
  north = res.body.trip.id;
  const fam = await owner.as('post', `/api/admin/families?trip=${north}`).send({ label: 'משפחת לוי' });
  assert.equal(fam.status, 201, JSON.stringify(fam.body));
  levi = fam.body.families.find((f) => f.label === 'משפחת לוי');
  assert.ok(levi);
  assert.equal(levi.inviteCode, null);
});

test('מנהל הטיול יוצר קישור למשפחה, וקישור חדש מחליף את הקודם', async () => {
  const first = await owner.as('post', `/api/admin/families/${levi.key}/invite?trip=${north}`);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.match(first.body.inviteCode, /^[a-z2-9]{10}$/);
  const second = await owner.as('post', `/api/admin/families/${levi.key}/invite?trip=${north}`);
  leviCode = second.body.inviteCode;
  assert.notEqual(leviCode, first.body.inviteCode);

  const list = await owner.as('get', `/api/admin/families?trip=${north}`);
  assert.equal(list.body.families.find((f) => f.key === levi.key).inviteCode, leviCode);

  // הקוד הקודם כבר לא מוביל לשום מקום
  const old = await signUp();
  assert.equal((await old.as('post', '/api/trips/join').send({ code: first.body.inviteCode })).status, 404);
});

test('הרשמה עם הקישור של המשפחה: נכנסים לטיול ולמשפחה, בלי קשר לשם המשפחה', async () => {
  const reg = await api().post('/api/auth/register').send({
    firstName: 'נועה', lastName: 'כהן', email: 'noa@test.com', password: 'secret123', inviteCode: leviCode.toUpperCase(),
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  assert.equal(reg.body.family, 'משפחת לוי');
  const members = await TripMember.find({ user: { $exists: true } }).populate('user').lean();
  const noa = members.find((m) => m.user?.email === 'noa@test.com');
  assert.equal(String(noa.trip), north);
  assert.equal(noa.family, levi.key);
});

test('מי שכבר רשום מצטרף עם הקישור, ונכנס למשפחה', async () => {
  const dan = await signUp({ firstName: 'דן', lastName: 'מזרחי' });
  const res = await dan.as('post', '/api/trips/join').send({ code: leviCode });
  assert.equal(res.status, 201);
  assert.equal(res.body.family, 'משפחת לוי');
  assert.equal(res.body.trip.id, north);
  const member = await TripMember.findOne({ user: dan.user.id, trip: north }).lean();
  assert.equal(member.family, levi.key);
});

test('מנהל משפחה שולח קישור רק למשפחה שלו, ומשתתף רגיל לא בכלל', async () => {
  const other = await owner.as('post', `/api/admin/families?trip=${north}`).send({ label: 'משפחת ברק' });
  const barak = other.body.families.find((f) => f.label === 'משפחת ברק');

  const head = await signUp({ firstName: 'רון', lastName: 'לוי' });
  assert.equal((await head.as('post', '/api/trips/join').send({ code: leviCode })).status, 201);
  // משתתף רגיל
  assert.equal((await head.as('post', `/api/admin/families/${levi.key}/invite?trip=${north}`)).status, 404);

  await TripMember.updateOne({ user: head.user.id, trip: north }, { $set: { isAdmin: true } });
  const list = await head.as('get', `/api/admin/families?trip=${north}`);
  assert.equal(list.status, 200);
  assert.equal(list.body.families.find((f) => f.key === levi.key).inviteCode, leviCode);
  assert.equal('inviteCode' in list.body.families.find((f) => f.key === barak.key), false);

  assert.equal((await head.as('post', `/api/admin/families/${levi.key}/invite?trip=${north}`)).status, 200);
  assert.equal((await head.as('post', `/api/admin/families/${barak.key}/invite?trip=${north}`)).status, 403);
  assert.equal(await Family.countDocuments({ key: barak.key, inviteCode: { $type: 'string' } }), 0);
});
