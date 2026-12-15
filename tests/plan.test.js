const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const { PLAN_DAYS } = require('../utils/trip');

// כל בדיקה ביום משלה בתוכנית, כדי שלא יתערבבו פריטים
const [DAY_A, DAY_B, DAY_C, DAY_D, DAY_E] = PLAN_DAYS;
const item = (extra = {}) => ({ start: '10:00', end: '12:00', title: 'הקולוסיאום', ...extra });

test('התוכנית דורשת התחברות', async () => {
  assert.equal((await api().get('/api/plan')).status, 401);
  assert.equal((await api().get(`/api/plan/${DAY_A}`)).status, 401);
  assert.equal((await api().post(`/api/plan/${DAY_A}`).send(item())).status, 401);
});

test('הוספת פריט: נשמר עם כל השדות ושם מי שהוסיף, וממוין לפי שעה', async () => {
  const user = await signUp({ firstName: 'נועה', lastName: 'בדיקות' });
  const first = await user.as('post', `/api/plan/${DAY_A}`).send(item({
    start: '18:00', end: '', title: '  ארוחת ערב  ', who: 'כולם', booked: true, note: 'להזמין מקום', link: 'https://example.com/table',
  }));
  assert.equal(first.status, 201);
  assert.equal(first.body.items.length, 1);
  const [dinner] = first.body.items;
  assert.equal(dinner.title, 'ארוחת ערב');
  assert.equal(dinner.date, DAY_A);
  assert.equal(dinner.start, '18:00');
  assert.equal(dinner.end, '');
  assert.equal(dinner.who, 'כולם');
  assert.equal(dinner.booked, true);
  assert.equal(dinner.note, 'להזמין מקום');
  assert.equal(dinner.link, 'https://example.com/table');
  assert.equal(dinner.createdBy, 'נועה בדיקות');
  assert.equal(dinner.updatedBy, 'נועה בדיקות');

  const second = await user.as('post', `/api/plan/${DAY_A}`).send(item({ start: '09:00', end: '11:00', title: 'ארוחת בוקר' }));
  assert.equal(second.status, 201);
  assert.deepEqual(second.body.items.map((i) => i.start), ['09:00', '18:00']);

  // התוכנית משותפת: משתמש אחר רואה אותה, וגם ברשימה של כל הימים
  const other = await signUp();
  const day = await other.as('get', `/api/plan/${DAY_A}`);
  assert.equal(day.status, 200);
  assert.equal(day.body.items.length, 2);
  const all = await other.as('get', '/api/plan');
  assert.deepEqual(all.body.days, PLAN_DAYS);
  assert.equal(all.body.items.filter((i) => i.date === DAY_A).length, 2);
});

test('פריט לא תקין לא נשמר', async () => {
  const user = await signUp();
  const bad = [
    item({ title: '   ' }),
    item({ start: '' }),
    item({ start: '24:00' }),
    item({ start: '9:00' }),
    item({ end: '25:00' }),
    item({ start: '12:00', end: '12:00' }),
    item({ start: '12:00', end: '11:30' }),
    item({ title: 'א'.repeat(121) }),
    item({ who: 'א'.repeat(81) }),
    item({ note: 'א'.repeat(501) }),
    item({ link: 'javascript:alert(1)' }),
    item({ link: `https://example.com/${'a'.repeat(300)}` }),
  ];
  for (const body of bad) {
    const res = await user.as('post', `/api/plan/${DAY_B}`).send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.message);
  }
  assert.equal((await user.as('get', `/api/plan/${DAY_B}`)).body.items.length, 0);
});

test('כל אחד יכול לערוך פריט, ונשמר מי עדכן אחרון', async () => {
  const owner = await signUp({ firstName: 'דנה' });
  const other = await signUp({ firstName: 'רון', lastName: 'ברק' });
  const { body } = await owner.as('post', `/api/plan/${DAY_C}`).send(item());
  const { id } = body.items[0];

  const edit = await other.as('put', `/api/plan/${DAY_C}/${id}`).send(item({ title: 'הוותיקן', booked: true }));
  assert.equal(edit.status, 200);
  const [changed] = edit.body.items;
  assert.equal(changed.title, 'הוותיקן');
  assert.equal(changed.booked, true);
  assert.equal(changed.createdBy, 'דנה בדיקות');
  assert.equal(changed.updatedBy, 'רון ברק');

  // עריכה לא תקינה לא משנה כלום
  assert.equal((await other.as('put', `/api/plan/${DAY_C}/${id}`).send(item({ title: '' }))).status, 400);
  assert.equal((await owner.as('get', `/api/plan/${DAY_C}`)).body.items[0].title, 'הוותיקן');
});

test('עריכה ומחיקה רק של פריט שקיים באותו יום', async () => {
  const user = await signUp();
  const { body } = await user.as('post', `/api/plan/${DAY_D}`).send(item());
  const { id } = body.items[0];

  // הפריט שייך ליום אחר
  assert.equal((await user.as('put', `/api/plan/${DAY_E}/${id}`).send(item())).status, 404);
  await user.as('delete', `/api/plan/${DAY_E}/${id}`);
  assert.equal((await user.as('get', `/api/plan/${DAY_D}`)).body.items.length, 1);

  // מזהה לא תקין או שלא קיים
  assert.equal((await user.as('put', `/api/plan/${DAY_D}/not-an-id`).send(item())).status, 404);
  assert.equal((await user.as('put', `/api/plan/${DAY_D}/0123456789abcdef01234567`).send(item())).status, 404);
  assert.equal((await user.as('delete', `/api/plan/${DAY_D}/not-an-id`)).status, 404);

  // מחיקה, גם על ידי מי שלא הוסיף
  const other = await signUp();
  const del = await other.as('delete', `/api/plan/${DAY_D}/${id}`);
  assert.equal(del.status, 200);
  assert.equal(del.body.items.length, 0);
});

test('"אני מצטרף": נכנסים ויוצאים, רואים מי בפנים, ואפשר לצרף את כל המשפחה', async () => {
  const User = require('../models/User');
  const DAY_F = PLAN_DAYS[5];
  const dana = await signUp({ firstName: 'דנה', lastName: 'מצטרפת' });
  const yoni = await signUp({ firstName: 'יוני', lastName: 'מצטרף' });
  const kid = await signUp({ firstName: 'ילד', lastName: 'מצטרף' });
  const stranger = await signUp({ firstName: 'זר', lastName: 'אחר' });
  await User.updateMany({ _id: { $in: [dana.user.id, kid.user.id] } }, { family: 'join-test' });
  await User.updateMany({ _id: { $in: [yoni.user.id, stranger.user.id] } }, { family: 'join-other' });

  const { body } = await dana.as('post', `/api/plan/${DAY_F}`).send(item({ title: 'שנירקול' }));
  const id = body.items[0].id;
  assert.deepEqual(body.items[0].joiners, []);
  assert.equal(body.items[0].joined, false);

  // דנה מצטרפת עם המשפחה, יוני לבד
  const withFamily = await dana.as('put', `/api/plan/${DAY_F}/${id}/join`).send({ join: true, withFamily: true });
  assert.equal(withFamily.status, 200);
  assert.deepEqual(withFamily.body.items[0].joiners.map((j) => j.name).sort(), ['דנה מצטרפת', 'ילד מצטרף']);
  assert.equal(withFamily.body.items[0].joined, true);

  const yoniIn = await yoni.as('put', `/api/plan/${DAY_F}/${id}/join`).send({ join: true });
  assert.equal(yoniIn.body.items[0].joiners.length, 3);
  assert.equal(yoniIn.body.items[0].joined, true);

  // לחיצה כפולה לא מוסיפה פעמיים, ועריכת הפריט לא מוחקת את המצטרפים
  await yoni.as('put', `/api/plan/${DAY_F}/${id}/join`).send({ join: true });
  const edited = await stranger.as('put', `/api/plan/${DAY_F}/${id}`).send(item({ title: 'שנירקול בחוף' }));
  assert.equal(edited.body.items[0].joiners.length, 3);
  assert.equal(edited.body.items[0].joined, false);

  const out = await yoni.as('put', `/api/plan/${DAY_F}/${id}/join`).send({ join: false });
  assert.equal(out.body.items[0].joiners.length, 2);
  assert.equal(out.body.items[0].joined, false);

  assert.equal((await yoni.as('put', `/api/plan/${DAY_F}/${id}/join`).send({ join: 'yes' })).status, 400);
  assert.equal((await yoni.as('put', `/api/plan/${DAY_F}/0123456789abcdef01234567/join`).send({ join: true })).status, 404);
  assert.equal((await api().put(`/api/plan/${DAY_F}/${id}/join`).send({ join: true })).status, 401);
});

test('עדכון ומחיקה של פריט שיש בו מצטרפים עובדים כרגיל', async () => {
  const PlanItem = require('../models/PlanItem');
  const me = await signUp();
  const other = await signUp();
  const date = require('../utils/trip').PLAN_DAYS[0];
  const created = await me.as('post', `/api/plan/${date}`).send({ title: 'שייט', start: '10:00' });
  const id = created.body.items.find((i) => i.title === 'שייט').id;
  await other.as('put', `/api/plan/${date}/${id}/join`).send({ join: true });

  const edited = await me.as('put', `/api/plan/${date}/${id}`).send({ title: 'שייט שקיעה', start: '17:30' });
  assert.equal(edited.status, 200);
  const item = edited.body.items.find((i) => i.id === id);
  assert.equal(item.start, '17:30');
  assert.equal(item.joiners.length, 1);

  const removed = await me.as('delete', `/api/plan/${date}/${id}`);
  assert.equal(removed.status, 200);
  assert.equal(await PlanItem.countDocuments({ _id: id }), 0);
});
