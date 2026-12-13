const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const User = require('../models/User');
const { validMonth, neededMonth, passportStatus } = require('../utils/passport');

const cruise = { kind: 'cruise', days: [{ date: '2027-08-15' }, { date: '2027-08-22' }] };

test('תוקף דרכון: 6 חודשים אחרי היום האחרון של הטיול, עד סוף החודש שרשום בדרכון', () => {
  assert.equal(neededMonth(cruise), '2028-02');
  assert.equal(neededMonth({ days: [{ date: '2027-11-30' }] }), '2028-05');
  assert.equal(passportStatus('2028-02', cruise), 'ok');
  assert.equal(passportStatus('2031-07', cruise), 'ok');
  assert.equal(passportStatus('2028-01', cruise), 'renew');
  assert.equal(passportStatus(undefined, cruise), 'missing');
  assert.equal(passportStatus('2020-01', { kind: 'land', days: cruise.days }), 'not-needed');
  assert.equal(passportStatus(undefined, { kind: 'flight', days: cruise.days }), 'missing');
});

test('רק חודש ושנה הגיוניים נחשבים תאריך תפוגה', () => {
  for (const ok of ['2028-02', '2035-12']) assert.ok(validMonth(ok), ok);
  for (const bad of ['2028-13', '2028-2', '28-02', '2028-02-01', '12345678', '', null, 'A1234567']) {
    assert.equal(validMonth(bad), false, String(bad));
  }
});

test('כל אחד שומר את החודש שבו הדרכון שלו פג, ורק אותו', async () => {
  const user = await signUp();
  let res = await user.as('get', '/api/passport');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { expiry: null, needed: true, neededMonth: '2028-02', status: 'missing' });

  res = await user.as('put', '/api/passport').send({ expiry: '2028-01', number: 'A1234567' });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'renew');
  let saved = await User.findById(user.user.id).lean();
  assert.equal(saved.passportExpiry, '2028-01');
  assert.equal(JSON.stringify(saved).includes('A1234567'), false);

  res = await user.as('put', '/api/passport').send({ expiry: '2030-06' });
  assert.equal(res.body.status, 'ok');

  // מספר דרכון או תאריך מלא לא נשמרים
  assert.equal((await user.as('put', '/api/passport').send({ expiry: 'A1234567' })).status, 400);
  assert.equal((await user.as('put', '/api/passport').send({ expiry: '2030-06-15' })).status, 400);
  saved = await User.findById(user.user.id).lean();
  assert.equal(saved.passportExpiry, '2030-06');

  res = await user.as('put', '/api/passport').send({ expiry: '' });
  assert.equal(res.body.status, 'missing');
  saved = await User.findById(user.user.id).lean();
  assert.equal(saved.passportExpiry, undefined);
});

test('בלי התחברות אין גישה לתוקף הדרכון', async () => {
  assert.equal((await api().get('/api/passport')).status, 401);
  assert.equal((await api().put('/api/passport').send({ expiry: '2030-01' })).status, 401);
});

test('המנהלים רואים בדף "מי מוכן לטיול" מי צריך לחדש דרכון', async () => {
  const boss = await signUp({ email: 'admin@test.com', firstName: 'דנה', lastName: 'אלון' });
  const noa = await signUp({ firstName: 'נועה', lastName: 'ברק' });
  await noa.as('put', '/api/passport').send({ expiry: '2027-12' });

  const res = await boss.as('get', '/api/admin/readiness');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.passport, { needed: true, neededMonth: '2028-02' });
  const row = res.body.families.flatMap((f) => f.people).find((p) => p.name === 'נועה ברק');
  assert.equal(row.passport, 'renew');
  assert.equal(row.passportExpiry, '2027-12');
  assert.ok(res.body.totals.passportRenew >= 1);
});
