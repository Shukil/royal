const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const ClientError = require('../models/ClientError');
const { cleanPage } = require('../routes/clientErrors');

// מנהל האתר (ADMIN_EMAILS בבדיקות), ממשפחת אלון שבנתונים לדוגמה
let bossOnce;
const boss = () => (bossOnce ??= signUp({ email: 'admin@test.com', lastName: 'אלון' }));

test('דיווח על תקלה נשמר בלי שום פרט על מי שדיווח, גם בלי התחברות', async () => {
  const sent = await api().post('/api/client-errors').send({
    kind: 'screen',
    message: '  Cannot read   properties of undefined ',
    page: '/schedule/65a1b2c3d4e5f60718293a4b?x=1#top',
    version: 'abc1234',
    device: 'iPhone · Safari',
    offline: true,
    userId: 'x',
    email: 'a@b.com',
  });
  assert.equal(sent.status, 204);

  const saved = await ClientError.findOne({ message: 'Cannot read properties of undefined' }).lean();
  assert.ok(saved);
  assert.deepEqual(
    Object.keys(saved).sort(),
    ['__v', '_id', 'createdAt', 'device', 'key', 'kind', 'message', 'offline', 'page', 'version'],
  );
  assert.equal(saved.page, '/schedule/:id');
  assert.equal(saved.offline, true);
});

test('מייל, מספר ארוך ופרמטרים בכתובת לא נשמרים', async () => {
  await api().post('/api/client-errors').send({
    kind: 'script',
    message: 'failed for dana@test.com at https://cruise.example/plan?token=secret phone 050-123-4567',
    page: '/plan',
  });
  const saved = await ClientError.findOne({ kind: 'script', page: '/plan' }).lean();
  assert.equal(saved.message, 'failed for … at https://cruise.example/plan phone …');
});

test('דיווח בלי סוג מוכר או בלי הודעה נדחה', async () => {
  assert.equal((await api().post('/api/client-errors').send({ kind: 'other', message: 'שגיאה' })).status, 400);
  assert.equal((await api().post('/api/client-errors').send({ kind: 'screen', message: ' ' })).status, 400);
  assert.equal((await api().post('/api/client-errors').send({})).status, 400);
});

test('הדף נשמר רק כנתיב, ומזהים מוחלפים', () => {
  assert.equal(cleanPage('/guide/rome'), '/guide/rome');
  assert.equal(cleanPage('/schedule/65a1b2c3d4e5f60718293a4b'), '/schedule/:id');
  assert.equal(cleanPage('https://evil.example/x'), '');
  assert.equal(cleanPage('/reset-password?token=abc'), '/reset-password');
});

test('הדיווחים נמחקים לבד: אינדקס TTL של 30 יום', async () => {
  await ClientError.init();
  const indexes = await ClientError.collection.indexes();
  const ttl = indexes.find((i) => i.key.createdAt === 1);
  assert.equal(ttl.expireAfterSeconds, 30 * 24 * 60 * 60);
});

test('רק מנהלים רואים את התקלות, מקובצות, ומוחקים אותן', async () => {
  for (const line of [12, 40, 7]) {
    await api().post('/api/client-errors').send({ kind: 'screen', message: `x is not a function at line ${line}`, page: '/plan', device: 'Android · Chrome' });
  }
  await api().post('/api/client-errors').send({ kind: 'screen', message: 'x is not a function at line 3', page: '/tasks', device: 'iPhone · Safari' });

  const user = await signUp();
  assert.equal((await user.as('get', '/api/admin/errors')).status, 404);
  assert.equal((await user.as('delete', '/api/admin/errors?all=1')).status, 404);
  assert.equal((await api().get('/api/admin/errors')).status, 401);

  const admin = await boss();
  const list = (await admin.as('get', '/api/admin/errors')).body;
  const group = list.groups.find((g) => g.message.startsWith('x is not a function'));
  assert.equal(group.count, 4);
  assert.deepEqual(group.pages, ['/plan', '/tasks']);
  assert.deepEqual(group.devices, ['Android · Chrome', 'iPhone · Safari']);
  assert.equal(list.keepDays, 30);

  assert.equal((await admin.as('delete', '/api/admin/errors')).status, 400);
  assert.equal((await admin.as('delete', `/api/admin/errors?key=${encodeURIComponent(group.key)}`)).status, 200);
  const after = (await admin.as('get', '/api/admin/errors')).body;
  assert.ok(!after.groups.some((g) => g.key === group.key));

  assert.equal((await admin.as('delete', '/api/admin/errors?all=1')).status, 200);
  assert.equal((await admin.as('get', '/api/admin/errors')).body.total, 0);
});

test('דף ניהול המשפחות עדיין עובד אחרי הנתיב החדש', async () => {
  const admin = await boss();
  assert.equal((await admin.as('get', '/api/admin/families')).status, 200);
});
