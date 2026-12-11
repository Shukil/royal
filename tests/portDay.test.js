const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const PortDay = require('../models/PortDay');
const { PORT_DAYS, PLAN_DAYS } = require('../utils/trip');

const [DAY_A, DAY_B, DAY_C, DAY_D] = PORT_DAYS;
const person = (body, user) => body.people.find((p) => p.id === user.user.id);

test('יום הנמל דורש התחברות, ורק בימי נמל', async () => {
  assert.equal((await api().get(`/api/port-day/${DAY_A}`)).status, 401);
  const user = await signUp();
  const notPort = PLAN_DAYS.find((d) => !PORT_DAYS.includes(d));
  assert.equal((await user.as('get', `/api/port-day/${notPort}`)).status, 404);
});

test('יום נמל חדש: בלי נקודת מפגש, עם כל הנוסעים והמשפחות', async () => {
  const user = await signUp({ firstName: 'תמר', lastName: 'ברק' });
  const res = await user.as('get', `/api/port-day/${DAY_A}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.me, user.user.id);
  assert.equal(res.body.meeting, null);
  assert.deepEqual(res.body.families, { alon: 'משפחת אלון', barak: 'משפחת ברק' });
  const me = person(res.body, user);
  assert.equal(me.name, 'תמר ברק');
  assert.equal(me.family, 'barak');
  assert.equal(me.aboard, null);
});

test('נקודת מפגש: קביעה, שינוי ומחיקה', async () => {
  const user = await signUp({ firstName: 'עידו' });
  const other = await signUp();

  const set = await user.as('put', `/api/port-day/${DAY_B}/meeting`).send({ place: '  ליד המזרקה  ', time: '16:30' });
  assert.equal(set.status, 200);
  assert.equal(set.body.meeting.place, 'ליד המזרקה');
  assert.equal(set.body.meeting.time, '16:30');
  assert.equal(set.body.meeting.updatedBy, 'עידו בדיקות');

  // כולם רואים, וכל אחד יכול לשנות. שעה לא חובה
  const seen = await other.as('get', `/api/port-day/${DAY_B}`);
  assert.equal(seen.body.meeting.place, 'ליד המזרקה');
  const changed = await other.as('put', `/api/port-day/${DAY_B}/meeting`).send({ place: 'בכניסה לנמל' });
  assert.equal(changed.body.meeting.place, 'בכניסה לנמל');
  assert.equal(changed.body.meeting.time, '');

  // לא משפיע על ימים אחרים
  assert.equal((await user.as('get', `/api/port-day/${DAY_C}`)).body.meeting, null);

  // מקום ריק מוחק
  const cleared = await user.as('put', `/api/port-day/${DAY_B}/meeting`).send({ place: '', time: '10:00' });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.meeting, null);
});

test('נקודת מפגש לא תקינה לא נשמרת', async () => {
  const user = await signUp();
  for (const body of [{ place: 'א'.repeat(121) }, { place: 'הנמל', time: '25:00' }, { place: 'הנמל', time: '4pm' }]) {
    assert.equal((await user.as('put', `/api/port-day/${DAY_C}/meeting`).send(body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await user.as('get', `/api/port-day/${DAY_C}`)).body.meeting, null);
});

test('חזרה לספינה: סימון כמה נוסעים יחד, ביטול, ובלי כפילויות', async () => {
  const mom = await signUp({ firstName: 'אמא', lastName: 'אלון' });
  const kid = await signUp({ firstName: 'ילד', lastName: 'אלון' });
  const stranger = await signUp();

  const ids = [mom.user.id, kid.user.id];
  const marked = await mom.as('put', `/api/port-day/${DAY_D}/aboard`).send({ userIds: ids, aboard: true });
  assert.equal(marked.status, 200);
  for (const u of [mom, kid]) {
    const p = person(marked.body, u);
    assert.equal(p.aboard.by, 'אמא אלון');
    assert.ok(p.aboard.at);
  }
  assert.equal(person(marked.body, stranger).aboard, null);

  // סימון חוזר (גם עם מזהה כפול) לא מוסיף רשומה שנייה
  await kid.as('put', `/api/port-day/${DAY_D}/aboard`).send({ userIds: [kid.user.id, kid.user.id], aboard: true });
  const doc = await PortDay.findOne({ date: DAY_D }).lean();
  assert.equal(doc.aboard.length, 2);
  assert.equal(doc.aboard.find((a) => String(a.user) === kid.user.id).by, 'ילד אלון');

  // ביטול
  const unmarked = await stranger.as('put', `/api/port-day/${DAY_D}/aboard`).send({ userIds: [kid.user.id], aboard: false });
  assert.equal(person(unmarked.body, kid).aboard, null);
  assert.ok(person(unmarked.body, mom).aboard);

  // הסימון שייך ליום הזה בלבד
  assert.equal(person((await mom.as('get', `/api/port-day/${DAY_A}`)).body, mom).aboard, null);
});

test('חזרה לספינה: בלי נוסעים תקינים הבקשה נדחית', async () => {
  const user = await signUp();
  for (const body of [{}, { userIds: [] }, { userIds: 'x' }, { userIds: ['not-an-id'] }]) {
    assert.equal((await user.as('put', `/api/port-day/${DAY_A}/aboard`).send({ ...body, aboard: true })).status, 400, JSON.stringify(body));
  }
  // מזהה תקין של משתמש שלא קיים לא נשמר
  const ghost = await user.as('put', `/api/port-day/${DAY_A}/aboard`).send({ userIds: ['0123456789abcdef01234567'], aboard: true });
  assert.equal(ghost.status, 200);
  const doc = await PortDay.findOne({ date: DAY_A }).lean();
  assert.equal(doc?.aboard?.length || 0, 0);
});
