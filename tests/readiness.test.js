const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const TripMember = require('../models/TripMember');

// ההכנות נשמרות בחברות של המשתמש בטיול
const readinessOf = async (userId) => (await TripMember.findOne({ user: userId }).lean()).readiness;
const PushSubscription = require('../models/PushSubscription');

// מנהל האתר (ADMIN_EMAILS בבדיקות), ממשפחת אלון שבנתונים לדוגמה (שמות מומצאים)
let bossOnce;
const boss = () => (bossOnce ??= signUp({ email: 'admin@test.com', firstName: 'דנה', lastName: 'אלון' }));

test('משתמש מדווח על ההכנות שלו, והשרת שומר רק שדות מוכרים', async () => {
  const user = await signUp({ firstName: 'מאיה', lastName: 'ברק' });
  const prepAt = Date.now() - 60 * 1000;
  const sent = await user.as('put', '/api/readiness').send({ installed: true, prepAt, prepResult: 'full', isAdmin: true, extra: 'x' });
  assert.equal(sent.status, 204);

  const saved = await readinessOf(user.user.id);
  assert.equal(saved.installed, true);
  assert.equal(saved.prepAt.getTime(), prepAt);
  assert.equal(saved.prepResult, 'full');
  // בבדיקות מתחברים בלי "השאר אותי מחובר"
  assert.equal(saved.longLogin, false);
  assert.ok(saved.seenAt);
  assert.equal((await TripMember.findOne({ user: user.user.id }).lean()).isAdmin, false);
  assert.equal(saved.extra, undefined);
});

test('תאריך הכנה לא הגיוני ותוצאה לא מוכרת לא נשמרים', async () => {
  const user = await signUp();
  await user.as('put', '/api/readiness').send({ installed: 'yes', prepAt: Date.now() + 10 * 24 * 60 * 60 * 1000, prepResult: 'full' });
  let saved = await readinessOf(user.user.id);
  assert.equal(saved.installed, false);
  assert.equal(saved.prepAt, undefined);
  assert.equal(saved.prepResult, undefined);

  await user.as('put', '/api/readiness').send({ prepAt: Date.now(), prepResult: 'everything' });
  saved = await readinessOf(user.user.id);
  assert.ok(saved.prepAt);
  assert.equal(saved.prepResult, undefined);
});

test('בלי התחברות אי אפשר לדווח', async () => {
  assert.equal((await api().put('/api/readiness').send({ installed: true })).status, 401);
});

test('רק מנהלים רואים את הרשימה: לפי משפחות, עם התראות, ומי מהחדרים עוד לא נרשם', async () => {
  const admin = await boss();
  const shira = await signUp({ firstName: 'שירה', lastName: 'ברק' });
  await PushSubscription.create({ user: shira.user.id, endpoint: 'https://fcm.googleapis.com/fcm/send/test-1', keys: { p256dh: 'a', auth: 'b' } });
  await shira.as('put', '/api/readiness').send({ installed: true, prepAt: Date.now(), prepResult: 'mostly' });

  assert.equal((await shira.as('get', '/api/admin/readiness')).status, 404);
  assert.equal((await api().get('/api/admin/readiness')).status, 401);

  const res = await admin.as('get', '/api/admin/readiness');
  assert.equal(res.status, 200);
  const barak = res.body.families.find((f) => f.key === 'barak');
  const row = barak.people.find((p) => p.name === 'שירה ברק');
  assert.equal(row.pushDevices, 1);
  assert.equal(row.installed, true);
  assert.equal(row.prepResult, 'mostly');
  assert.equal(row.cabin, '12020');
  assert.equal(row.email, undefined);

  // דנה (12001) ושירה (12020) נרשמו; יוני ועידו עוד לא
  const missing = Object.fromEntries(res.body.notRegistered.map((c) => [c.cabin, c.names]));
  assert.deepEqual(missing['12001'], ['יוני']);
  assert.deepEqual(missing['12020'], ['עידו']);

  assert.ok(res.body.totals.people >= 2);
  assert.ok(res.body.totals.push >= 1);
  assert.ok(res.body.totals.prepared >= 1);
});

test('דף ניהול המשפחות עדיין עובד אחרי הנתיב החדש', async () => {
  const admin = await boss();
  assert.equal((await admin.as('get', '/api/admin/families')).status, 200);
});
