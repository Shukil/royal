const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');

test('שעון הספינה דורש התחברות', async () => {
  assert.equal((await api().get('/api/ship-clock')).status, 401);
  assert.equal((await api().put('/api/ship-clock/2027-08-16').send({ shift: 1 })).status, 401);
});

test('עדכון, שינוי וחזרה לשעה המקומית', async () => {
  const user = await signUp({ firstName: 'יוני', lastName: 'אלון' });
  const other = await signUp();

  assert.deepEqual((await user.as('get', '/api/ship-clock')).body, { days: {} });

  const set = await user.as('put', '/api/ship-clock/2027-08-16').send({ shift: 1 });
  assert.equal(set.status, 200);
  assert.equal(set.body.days['2027-08-16'].shift, 1);
  assert.equal(set.body.days['2027-08-16'].updatedBy, 'יוני אלון');
  assert.ok(set.body.days['2027-08-16'].updatedAt);

  // כולם רואים, וכל אחד יכול לתקן
  const fixed = await other.as('put', '/api/ship-clock/2027-08-16').send({ shift: '-1' });
  assert.equal(fixed.body.days['2027-08-16'].shift, -1);
  assert.equal(fixed.body.days['2027-08-16'].updatedBy, 'בודק בדיקות');
  await other.as('put', '/api/ship-clock/2027-08-20').send({ shift: 2 });
  assert.deepEqual(Object.keys((await user.as('get', '/api/ship-clock')).body.days).sort(), ['2027-08-16', '2027-08-20']);

  // 0 מחזיר את היום לשעה המקומית
  const reset = await user.as('put', '/api/ship-clock/2027-08-16').send({ shift: 0 });
  assert.equal(reset.status, 200);
  assert.deepEqual(Object.keys(reset.body.days), ['2027-08-20']);
});

test('רק בימי ההפלגה, ורק הפרש של עד שעתיים בשעות שלמות', async () => {
  const user = await signUp();
  // היום הראשון והאחרון של ההפלגה מותרים
  assert.equal((await user.as('put', '/api/ship-clock/2027-08-15').send({ shift: 1 })).status, 200);
  assert.equal((await user.as('put', '/api/ship-clock/2027-08-22').send({ shift: -2 })).status, 200);

  for (const date of ['2027-08-14', '2027-08-23', '2027-8-16', 'today']) {
    assert.equal((await user.as('put', `/api/ship-clock/${date}`).send({ shift: 1 })).status, 400, date);
  }
  for (const shift of [3, -3, 1.5, 'abc', undefined]) {
    const res = await user.as('put', '/api/ship-clock/2027-08-17').send({ shift });
    assert.equal(res.status, 400, String(shift));
  }
  assert.equal((await user.as('get', '/api/ship-clock')).body.days['2027-08-17'], undefined);
});
