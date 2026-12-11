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
