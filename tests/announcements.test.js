const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');

test('רק מנהלים מפרסמים ומוחקים הודעות, וכולם רואים אותן', async () => {
  const boss = await signUp({ email: 'admin@test.com' });
  const user = await signUp();

  assert.equal((await user.as('post', '/api/announcements').send({ text: 'שלום', hours: 6 })).status, 404);
  assert.equal((await boss.as('post', '/api/announcements').send({ text: '', hours: 6 })).status, 400);
  assert.equal((await boss.as('post', '/api/announcements').send({ text: 'שלום', hours: 5 })).status, 400);

  const created = await boss.as('post', '/api/announcements').send({ text: 'נפגשים בלובי ב-8:00', hours: 6 });
  assert.equal(created.status, 201);
  const { id } = created.body.announcement;

  const seen = await user.as('get', '/api/announcements');
  assert.equal(seen.body.announcements[0].text, 'נפגשים בלובי ב-8:00');
  assert.equal(seen.body.announcements[0].by, 'בודק בדיקות');

  assert.equal((await user.as('delete', `/api/announcements/${id}`)).status, 404);
  assert.equal((await boss.as('delete', `/api/announcements/${id}`)).status, 200);
  assert.equal((await user.as('get', '/api/announcements')).body.announcements.length, 0);
});

test('הודעה שפג תוקפה לא מוצגת', async () => {
  const Announcement = require('../models/Announcement');
  const user = await signUp();
  await Announcement.create({ text: 'ישנה', until: new Date(Date.now() - 1000) });
  assert.ok(!(await user.as('get', '/api/announcements')).body.announcements.some((a) => a.text === 'ישנה'));
});

test('מנהל עורך הודעה פעילה: טקסט, ואם רוצים גם זמן הצגה חדש', async () => {
  // המנהל כבר נרשם בבדיקה הראשונה, אז כאן רק מתחברים
  const login = await api().post('/api/auth/login').send({ email: 'admin@test.com', password: 'secret123' });
  const boss = { as: (method, url) => api()[method](url).set('Authorization', `Bearer ${login.body.token}`) };
  const user = await signUp();
  const created = await boss.as('post', '/api/announcements').send({ text: 'נפגשים ב-8:00', hours: 2 });
  const { id, until } = created.body.announcement;
  assert.equal(created.body.announcement.editedAt, null);

  assert.equal((await user.as('put', `/api/announcements/${id}`).send({ text: 'נפרץ' })).status, 404);
  assert.equal((await boss.as('put', `/api/announcements/${id}`).send({ text: '  ' })).status, 400);
  assert.equal((await boss.as('put', `/api/announcements/${id}`).send({ text: 'א', hours: 5 })).status, 400);

  let res = await boss.as('put', `/api/announcements/${id}`).send({ text: 'נפגשים ב-8:30' });
  assert.equal(res.status, 200);
  assert.equal(res.body.announcement.text, 'נפגשים ב-8:30');
  assert.equal(res.body.announcement.until, until);
  assert.ok(res.body.announcement.editedAt);

  res = await boss.as('put', `/api/announcements/${id}`).send({ text: 'נפגשים ב-8:30', hours: 24, notify: true });
  assert.ok(new Date(res.body.announcement.until) > new Date(until));

  const seen = await user.as('get', '/api/announcements');
  assert.equal(seen.body.announcements.find((a) => a.id === id).text, 'נפגשים ב-8:30');

  const Announcement = require('../models/Announcement');
  const old = await Announcement.create({ text: 'ישנה', until: new Date(Date.now() - 1000) });
  assert.equal((await boss.as('put', `/api/announcements/${old._id}`).send({ text: 'חדשה' })).status, 404);
});
