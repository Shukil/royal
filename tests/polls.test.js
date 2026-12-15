const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const User = require('../models/User');
const { resultText } = require('../routes/polls');

// כל השמות והמשפחות כאן מומצאים (trip-data.example.json)
const inFamily = async (family, fields) => {
  const u = await signUp(fields);
  await User.updateOne({ _id: u.user.id }, { family });
  return u;
};

test('anyone can open a poll for everyone, vote once, change their vote and see the counts', async () => {
  const dana = await inFamily('alon', { firstName: 'דנה', lastName: 'אלון' });
  const roni = await inFamily('barak', { firstName: 'רון', lastName: 'ברק' });

  const created = await dana.as('post', '/api/polls').send({ question: 'איפה אוכלים הערב?', options: ['פיצה', ' סושי ', ''] });
  assert.equal(created.status, 201);
  const { id } = created.body.poll;
  assert.deepEqual(created.body.poll.options.map((o) => o.text), ['פיצה', 'סושי']);
  assert.equal(created.body.poll.canManage, true);

  let res = await roni.as('put', `/api/polls/${id}/vote`).send({ option: 0 });
  assert.equal(res.status, 200);
  assert.equal(res.body.poll.myVote, 0);
  res = await roni.as('put', `/api/polls/${id}/vote`).send({ option: 1 });
  assert.equal(res.body.poll.total, 1);
  assert.equal(res.body.poll.options[1].count, 1);
  assert.deepEqual(res.body.poll.options[1].voters, ['רון ברק']);
  assert.equal(res.body.poll.canManage, false);

  const bad = await roni.as('put', `/api/polls/${id}/vote`).send({ option: 5 });
  assert.equal(bad.status, 400);

  res = await roni.as('delete', `/api/polls/${id}/vote`);
  assert.equal(res.body.poll.myVote, null);
  assert.equal(res.body.poll.total, 0);
});

test('a family poll is seen only by that family', async () => {
  const a = await inFamily('alon');
  const sameFamily = await inFamily('alon');
  const other = await inFamily('barak');

  const created = await a.as('post', '/api/polls').send({ question: 'מתי נפגשים?', options: ['10:00', '11:00'], audience: 'family' });
  assert.equal(created.status, 201);
  const { id } = created.body.poll;

  const seen = await sameFamily.as('get', '/api/polls');
  assert.ok(seen.body.polls.some((p) => p.id === id));
  const hidden = await other.as('get', '/api/polls');
  assert.ok(!hidden.body.polls.some((p) => p.id === id));
  const vote = await other.as('put', `/api/polls/${id}/vote`).send({ option: 0 });
  assert.equal(vote.status, 404);
});

test('only the person who opened it can close or delete it, and a closed poll takes no votes', async () => {
  const owner = await inFamily('alon');
  const voter = await inFamily('alon');
  const { body } = await owner.as('post', '/api/polls').send({ question: 'שאלה', options: ['כן', 'לא'] });
  const { id } = body.poll;

  assert.equal((await voter.as('post', `/api/polls/${id}/close`)).status, 403);
  assert.equal((await voter.as('delete', `/api/polls/${id}`)).status, 403);

  await voter.as('put', `/api/polls/${id}/vote`).send({ option: 0 });
  const closed = await owner.as('post', `/api/polls/${id}/close`);
  assert.equal(closed.status, 200);
  assert.ok(closed.body.poll.closedAt);
  assert.equal((await voter.as('put', `/api/polls/${id}/vote`).send({ option: 1 })).status, 400);

  assert.equal((await owner.as('delete', `/api/polls/${id}`)).status, 200);
  assert.equal((await voter.as('put', `/api/polls/${id}/vote`).send({ option: 1 })).status, 404);
});

test('bad polls are refused', async () => {
  const me = await inFamily('alon');
  const noFamily = await inFamily(null);
  const send = (u, body) => u.as('post', '/api/polls').send(body);

  assert.equal((await send(me, { question: '', options: ['א', 'ב'] })).status, 400);
  assert.equal((await send(me, { question: 'ש', options: ['רק אחת'] })).status, 400);
  assert.equal((await send(me, { question: 'ש', options: ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז'] })).status, 400);
  assert.equal((await send(me, { question: 'ש', options: ['כן', 'כן'] })).status, 400);
  assert.equal((await send(me, { question: 'ש'.repeat(141), options: ['א', 'ב'] })).status, 400);
  assert.equal((await send(noFamily, { question: 'ש', options: ['א', 'ב'], audience: 'family' })).status, 400);
  assert.equal((await api().get('/api/polls')).status, 401);
});

test('one person can have only a few open polls at a time', async () => {
  const me = await inFamily('barak');
  for (let i = 0; i < 5; i += 1) {
    const res = await me.as('post', '/api/polls').send({ question: `שאלה ${i}`, options: ['א', 'ב'] });
    assert.equal(res.status, 201);
  }
  const sixth = await me.as('post', '/api/polls').send({ question: 'עוד אחת', options: ['א', 'ב'] });
  assert.equal(sixth.status, 400);
});

test('the result text names the winner or the tie', () => {
  const options = ['פיצה', 'סושי', 'פסטה'];
  assert.equal(resultText({ options, votes: [] }), 'אף אחד לא הצביע');
  assert.equal(resultText({ options, votes: [{ option: 1 }, { option: 1 }, { option: 0 }] }), 'נבחר: סושי (2 קולות)');
  assert.equal(resultText({ options, votes: [{ option: 0 }, { option: 2 }] }), 'תיקו: פיצה / פסטה (קול אחד לכל אחת)');
});

test('poll with several answers: each person can pick more than one, and total counts people', async () => {
  const dana = await inFamily('alon', { firstName: 'דנה', lastName: 'אלון' });
  const roni = await inFamily('barak', { firstName: 'רון', lastName: 'ברק' });
  const created = await dana.as('post', '/api/polls').send({ question: 'מה עושים בנמל?', options: ['חוף', 'מוזיאון', 'שוק'], multi: true });
  assert.equal(created.body.poll.multi, true);
  const { id } = created.body.poll;

  await roni.as('put', `/api/polls/${id}/vote`).send({ option: 0 });
  let res = await roni.as('put', `/api/polls/${id}/vote`).send({ option: 2 });
  assert.deepEqual(res.body.poll.myVotes, [0, 2]);
  assert.equal(res.body.poll.total, 1);
  res = await dana.as('put', `/api/polls/${id}/vote`).send({ option: 0 });
  assert.equal(res.body.poll.total, 2);
  assert.equal(res.body.poll.options[0].count, 2);

  // אותה בחירה פעמיים לא נספרת פעמיים, ו-on: false מוריד רק אותה
  await roni.as('put', `/api/polls/${id}/vote`).send({ option: 0 });
  res = await roni.as('put', `/api/polls/${id}/vote`).send({ option: 0, on: false });
  assert.deepEqual(res.body.poll.myVotes, [2]);
  assert.equal(res.body.poll.options[0].count, 1);

  // סקר רגיל נשאר עם בחירה אחת
  const single = await dana.as('post', '/api/polls').send({ question: 'מתי נפגשים?', options: ['8', '9'] });
  assert.equal(single.body.poll.multi, false);
  await roni.as('put', `/api/polls/${single.body.poll.id}/vote`).send({ option: 0 });
  res = await roni.as('put', `/api/polls/${single.body.poll.id}/vote`).send({ option: 1 });
  assert.deepEqual(res.body.poll.myVotes, [1]);
});

test('anyone who sees an open poll can add an answer, but not a duplicate or to a closed poll', async () => {
  const dana = await inFamily('alon', { firstName: 'דנה', lastName: 'אלון' });
  const roni = await inFamily('barak', { firstName: 'רון', lastName: 'ברק' });
  const created = await dana.as('post', '/api/polls').send({ question: 'איפה אוכלים?', options: ['פיצה', 'סושי'] });
  const { id } = created.body.poll;
  assert.equal(created.body.poll.canAdd, true);

  let res = await roni.as('post', `/api/polls/${id}/options`).send({ text: ' המבורגר ' });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.poll.options.map((o) => o.text), ['פיצה', 'סושי', 'המבורגר']);
  res = await roni.as('put', `/api/polls/${id}/vote`).send({ option: 2 });
  assert.equal(res.body.poll.options[2].count, 1);

  assert.equal((await roni.as('post', `/api/polls/${id}/options`).send({ text: 'פיצה' })).status, 400);
  assert.equal((await roni.as('post', `/api/polls/${id}/options`).send({ text: '  ' })).status, 400);

  // לסקר של משפחה אחרת אי אפשר להוסיף
  const family = await dana.as('post', '/api/polls').send({ question: 'מי לוקח מונית?', options: ['אני', 'את'], audience: 'family' });
  assert.equal((await roni.as('post', `/api/polls/${family.body.poll.id}/options`).send({ text: 'הוא' })).status, 404);

  for (let i = 0; i < 7; i += 1) await dana.as('post', `/api/polls/${id}/options`).send({ text: `מקום ${i}` });
  res = await dana.as('post', `/api/polls/${id}/options`).send({ text: 'עוד אחד' });
  assert.equal(res.status, 400);

  await dana.as('post', `/api/polls/${id}/close`);
  res = await roni.as('post', `/api/polls/${id}/options`).send({ text: 'סלט' });
  assert.equal(res.status, 400);
});
