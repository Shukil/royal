const { test } = require('node:test');
const assert = require('node:assert/strict');
const Event = require('../models/Event');
const { signUp } = require('./helpers');

let day = 0;
// כל אירוע ביום משלו, כדי שבדיקות שונות לא יתנגשו זו בזו בלו"ז
const nextDate = () => `2027-08-${String(1 + (day++ % 22)).padStart(2, '0')}`;
const eventBody = (extra = {}) => ({ type: 'all', title: 'ארוחת ערב', date: nextDate(), time: '21:00', ...extra });

test('רק יוצר האירוע יכול לערוך ולמחוק אותו', async () => {
  const owner = await signUp();
  const other = await signUp();
  const { body } = await owner.as('post', '/api/events').send(eventBody());

  const edit = await other.as('put', `/api/events/${body.id}`).send(eventBody({ title: 'נפרץ' }));
  assert.equal(edit.status, 403);
  const del = await other.as('delete', `/api/events/${body.id}`);
  assert.equal(del.status, 403);

  const ok = await owner.as('put', `/api/events/${body.id}`).send(eventBody({ title: 'ארוחת ערב בפיאצה' }));
  assert.equal(ok.status, 200);
  const after = await other.as('get', `/api/events/${body.id}`);
  assert.equal(after.body.title, 'ארוחת ערב בפיאצה');
});

test('עריכה בלי שינוי שעה לא מתנגשת באירוע עצמו', async () => {
  const owner = await signUp();
  const fields = eventBody();
  const { body } = await owner.as('post', '/api/events').send(fields);

  const res = await owner.as('put', `/api/events/${body.id}`).send({ ...fields, location: 'הלובי' });
  assert.equal(res.status, 200);

  // אבל אירוע חדש באותה שעה כן מתנגש
  const clash = await owner.as('post', '/api/events').send(fields);
  assert.equal(clash.status, 409);
});

test('עריכה שמוציאה מוזמן מוחקת את אישור ההגעה שלו', async () => {
  const owner = await signUp();
  const a = await signUp();
  const b = await signUp();
  const fields = eventBody({ type: 'custom', invitees: [a.user.id, b.user.id] });
  const { body } = await owner.as('post', '/api/events').send(fields);
  await a.as('put', `/api/events/${body.id}/rsvp`).send({ status: 'yes' });

  const res = await owner.as('put', `/api/events/${body.id}`).send({ ...fields, invitees: [b.user.id] });
  assert.equal(res.status, 200);

  assert.equal((await a.as('get', `/api/events/${body.id}`)).status, 404);
  const ev = await owner.as('get', `/api/events/${body.id}`);
  assert.deepEqual(ev.body.invitees, [b.user.id]);
  assert.equal(ev.body.counts.yes, 1); // רק היוצר
});

test('אירועים קבועים של הטיול לא נערכים ולא נמחקים', async () => {
  const user = await signUp();
  const system = await Event.findOne({ systemKey: { $exists: true }, type: 'all' }).lean();
  assert.ok(system, 'expected a seeded system event');

  const edit = await user.as('put', `/api/events/${system._id}`).send(eventBody());
  assert.equal(edit.status, 403);
  const del = await user.as('delete', `/api/events/${system._id}`);
  assert.equal(del.status, 403);
});

test('אירוע אישי לא נראה למשתמשים אחרים', async () => {
  const owner = await signUp();
  const other = await signUp();
  const { body } = await owner.as('post', '/api/events').send(eventBody({ type: 'personal' }));

  assert.equal((await other.as('get', `/api/events/${body.id}`)).status, 404);
  assert.equal((await other.as('put', `/api/events/${body.id}`).send(eventBody())).status, 404);
  const list = await other.as('get', '/api/events');
  assert.ok(!list.body.events.some((e) => e.id === body.id));
});

test('הזמנה על הספינה: סוג ומספר אישור נשמרים ומתעדכנים', async () => {
  const owner = await signUp();
  const fields = eventBody({ type: 'personal', title: 'Chops Grille', category: 'dining', confirmation: 'RC-12345' });
  const { body } = await owner.as('post', '/api/events').send(fields);

  const ev = await owner.as('get', `/api/events/${body.id}`);
  assert.equal(ev.body.category, 'dining');
  assert.equal(ev.body.confirmation, 'RC-12345');
  const list = await owner.as('get', '/api/events');
  assert.equal(list.body.events.find((e) => e.id === body.id).category, 'dining');

  await owner.as('put', `/api/events/${body.id}`).send({ ...fields, category: 'show', confirmation: '' });
  const edited = await owner.as('get', `/api/events/${body.id}`);
  assert.equal(edited.body.category, 'show');
  assert.equal(edited.body.confirmation, '');

  assert.equal((await owner.as('post', '/api/events').send(eventBody({ category: 'spa' }))).status, 400);
  // בלי סוג: אירוע רגיל
  const plain = await owner.as('post', '/api/events').send(eventBody({ type: 'personal' }));
  assert.equal((await owner.as('get', `/api/events/${plain.body.id}`)).body.category, 'general');
});

test('מחיקת תגובה: רק מי שכתב, ותגובה עם תשובות נשארת במקומה בלי טקסט', async () => {
  const owner = await signUp();
  const other = await signUp();
  const { body } = await owner.as('post', '/api/events').send(eventBody());
  const url = `/api/events/${body.id}/comments`;

  const first = await owner.as('post', url).send({ text: 'מי מגיע?' });
  assert.equal(first.body.mine, true);
  const reply = await other.as('post', url).send({ text: 'אני', parentId: first.body.id });
  const lone = await owner.as('post', url).send({ text: 'טעות' });

  const view = await other.as('get', `/api/events/${body.id}`);
  const mine = Object.fromEntries(view.body.comments.map((c) => [c.id, c.mine]));
  assert.equal(mine[first.body.id], false);
  assert.equal(mine[reply.body.id], true);

  const notYours = await other.as('delete', `${url}/${first.body.id}`);
  assert.equal(notYours.status, 403);

  const kept = await owner.as('delete', `${url}/${first.body.id}`);
  assert.equal(kept.status, 200);
  assert.equal(kept.body.kept, true);
  const gone = await owner.as('delete', `${url}/${lone.body.id}`);
  assert.equal(gone.body.kept, false);
  const again = await owner.as('delete', `${url}/${lone.body.id}`);
  assert.equal(again.status, 404);

  const after = await other.as('get', `/api/events/${body.id}`);
  assert.deepEqual(after.body.comments.map((c) => c.id), [first.body.id, reply.body.id]);
  const deleted = after.body.comments[0];
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.text, '');
  assert.equal(after.body.comments[1].text, 'אני');
});
