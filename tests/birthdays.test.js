const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const User = require('../models/User');
const { validBirthday, celebratedOn, birthdaysInTrip } = require('../utils/birthday');

test('רק יום וחודש אמיתיים נחשבים יום הולדת', () => {
  for (const ok of ['08-17', '01-01', '12-31', '02-29']) assert.ok(validBirthday(ok), ok);
  for (const bad of ['02-30', '04-31', '13-01', '8-17', '1990-08-17', '17-08', '', null, undefined]) {
    assert.equal(validBirthday(bad), false, String(bad));
  }
});

test('מי שנולד ב-29.02 חוגג ב-28.02 בשנה שאינה מעוברת', () => {
  assert.equal(celebratedOn('02-29', 2027), '02-28');
  assert.equal(celebratedOn('02-29', 2028), '02-29');
  assert.equal(celebratedOn('08-17', 2027), '08-17');
});

test('רק ימי הולדת שיוצאים בימי הטיול, לפי סדר הימים', () => {
  const trip = { days: [{ date: '2027-08-15' }, { date: '2027-08-16' }, { date: '2027-08-17' }] };
  const users = [
    { firstName: 'נועה', lastName: 'ברק', birthday: '08-17' },
    { firstName: 'דנה', lastName: 'אלון', birthday: '08-15' },
    { firstName: 'יוסי', lastName: 'כהן', birthday: '09-01' },
    { firstName: 'רון', lastName: 'לוי' },
  ];
  assert.deepEqual(birthdaysInTrip(users, trip).map((b) => [b.date, b.name]), [
    ['2027-08-15', 'דנה אלון'],
    ['2027-08-17', 'נועה ברק'],
  ]);
});

test('כל אחד שומר את יום ההולדת שלו, ומי שבטיול רואה את מי שחוגג בטיול', async () => {
  const noa = await signUp({ firstName: 'נועה', lastName: 'ברק' });
  const dan = await signUp({ firstName: 'דן', lastName: 'שחר' });

  let res = await noa.as('get', '/api/birthdays/me');
  assert.deepEqual(res.body, { birthday: null });

  res = await noa.as('put', '/api/birthdays/me').send({ birthday: '08-17', year: 1990 });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { birthday: '08-17' });
  const saved = await User.findById(noa.user.id).lean();
  assert.equal(saved.birthday, '08-17');
  assert.equal(JSON.stringify(saved).includes('1990'), false);

  // יום הולדת מחוץ לימי הטיול לא מוצג לאף אחד
  await dan.as('put', '/api/birthdays/me').send({ birthday: '03-04' });

  res = await dan.as('get', '/api/birthdays');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.birthdays.map((b) => [b.date, b.name]), [['2027-08-17', 'נועה ברק']]);

  // תאריך מלא או לא תקין לא נשמרים
  assert.equal((await noa.as('put', '/api/birthdays/me').send({ birthday: '1990-08-17' })).status, 400);
  assert.equal((await noa.as('put', '/api/birthdays/me').send({ birthday: '02-30' })).status, 400);

  res = await noa.as('put', '/api/birthdays/me').send({ birthday: '' });
  assert.deepEqual(res.body, { birthday: null });
  assert.equal((await User.findById(noa.user.id).lean()).birthday, undefined);
  assert.deepEqual((await dan.as('get', '/api/birthdays')).body.birthdays, []);
});

test('בלי התחברות אין גישה לימי ההולדת', async () => {
  assert.equal((await api().get('/api/birthdays')).status, 401);
  assert.equal((await api().put('/api/birthdays/me').send({ birthday: '08-17' })).status, 401);
});
