const { test } = require('node:test');
const assert = require('node:assert/strict');
const { signUp } = require('./helpers');

test('משימות החדר משותפות לחדר בלבד, וכל מי שבחדר יכול למחוק', async () => {
  const yoni = await signUp({ firstName: 'יוני' });
  const dana = await signUp({ firstName: 'דנה' }); // אותו חדר
  const ron = await signUp({ firstName: 'רון' }); // חדר אחר

  const { body: task } = await yoni.as('post', '/api/cabin-tasks').send({ text: 'להביא מטען' });

  // גם אם מבקשים חדר אחר בנתיב, מקבלים רק את החדר שלך
  const ronView = await ron.as('get', '/api/cabin-tasks/12001');
  assert.equal(ronView.body.length, 0);
  assert.equal((await ron.as('put', `/api/cabin-tasks/${task._id}`).send({ isCompleted: true })).status, 404);
  assert.equal((await ron.as('delete', `/api/cabin-tasks/${task._id}`)).status, 404);

  const danaView = await dana.as('get', '/api/cabin-tasks/12001');
  assert.equal(danaView.body.length, 1);

  assert.equal((await dana.as('delete', `/api/cabin-tasks/${task._id}`)).status, 200);
  assert.equal((await yoni.as('get', '/api/cabin-tasks/12001')).body.length, 0);
  assert.equal((await dana.as('delete', `/api/cabin-tasks/${task._id}`)).status, 404);
});

test('משימה שנוספה בלי חיבור ונשלחה פעמיים (clientId) נשמרת פעם אחת', async () => {
  const yoni = await signUp({ firstName: 'יוני' });

  const first = await yoni.as('post', '/api/cabin-tasks').send({ text: 'לקנות קרם הגנה', clientId: 'abc-123' });
  assert.equal(first.status, 201);
  const again = await yoni.as('post', '/api/cabin-tasks').send({ text: 'לקנות קרם הגנה', clientId: 'abc-123' });
  assert.equal(again.status, 200);
  assert.equal(String(again.body._id), String(first.body._id));

  const list = (await yoni.as('get', '/api/cabin-tasks/mine')).body;
  assert.equal(list.filter((t) => t.text === 'לקנות קרם הגנה').length, 1);

  // מזהה לא תקין לא נשמר, והמשימה נוצרת כרגיל
  const odd = await yoni.as('post', '/api/cabin-tasks').send({ text: 'משימה אחרת', clientId: { $ne: null } });
  assert.equal(odd.status, 201);
  assert.equal(odd.body.clientId, undefined);
});
