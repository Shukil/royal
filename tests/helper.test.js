const { test } = require('node:test');
const assert = require('node:assert/strict');
const { signUp } = require('./helpers');
const UnansweredQuestion = require('../models/UnansweredQuestion');
const User = require('../models/User');

// מנהל האתר (ADMIN_EMAILS בבדיקות), ממשפחת אלון שבנתונים לדוגמה
let bossOnce;
const boss = () => (bossOnce ??= signUp({ email: 'admin@test.com', lastName: 'אלון' }));

test('שאלה שהצ׳אט לא ענה עליה נשמרת בלי פרטים על מי ששאל', async () => {
  const user = await signUp();
  const sent = await user.as('post', '/api/helper/unanswered').send({ text: '  איפה   הספא בספינה? ', userId: 'x', name: 'y' });
  assert.equal(sent.status, 204);

  const saved = await UnansweredQuestion.findOne({ text: 'איפה הספא בספינה?' }).lean();
  assert.ok(saved);
  assert.deepEqual(Object.keys(saved).sort(), ['__v', '_id', 'createdAt', 'key', 'text']);
  assert.equal(saved.key, 'איפה הספא בספינה');
});

test('מייל ומספר ארוך לא נשמרים, וטקסט ריק או ארוך מדי נדחה', async () => {
  const user = await signUp();
  await user.as('post', '/api/helper/unanswered').send({ text: 'הטלפון שלי 050-123-4567 והמייל a.b@test.com' });
  const saved = await UnansweredQuestion.findOne({ text: /^הטלפון שלי/ }).lean();
  assert.equal(saved.text, 'הטלפון שלי … והמייל …');

  assert.equal((await user.as('post', '/api/helper/unanswered').send({ text: ' ' })).status, 400);
  assert.equal((await user.as('post', '/api/helper/unanswered').send({ text: '?!' })).status, 400);
  assert.equal((await user.as('post', '/api/helper/unanswered').send({ text: 'א'.repeat(201) })).status, 400);
  assert.equal((await user.as('post', '/api/helper/unanswered').send({})).status, 400);
});

test('בלי התחברות אי אפשר לשלוח שאלה', async () => {
  const { api } = require('./helpers');
  assert.equal((await api().post('/api/helper/unanswered').send({ text: 'שלום שלום' })).status, 401);
});

test('הגבלה של 30 שאלות בשעה למשתמש', async () => {
  const user = await signUp();
  for (let i = 0; i < 30; i += 1) {
    assert.equal((await user.as('post', '/api/helper/unanswered').send({ text: `שאלה מספר ${'א'.repeat(i + 1)}` })).status, 204);
  }
  assert.equal((await user.as('post', '/api/helper/unanswered').send({ text: 'עוד שאלה' })).status, 429);
  await UnansweredQuestion.deleteMany({ text: /^שאלה מספר/ });
});

test('השאלות נמחקות לבד: אינדקס TTL של 60 יום, ושאלה ישנה לא מוצגת', async () => {
  await UnansweredQuestion.init();
  const indexes = await UnansweredQuestion.collection.indexes();
  const ttl = indexes.find((i) => i.key.createdAt === 1);
  assert.equal(ttl.expireAfterSeconds, 60 * 24 * 60 * 60);

  await UnansweredQuestion.create({ text: 'שאלה ישנה מאוד', key: 'שאלה ישנה מאוד', createdAt: new Date(Date.now() - 61 * 24 * 60 * 60 * 1000) });
  const admin = await boss();
  const list = await admin.as('get', '/api/helper/admin/unanswered');
  assert.ok(!list.body.groups.some((g) => g.text === 'שאלה ישנה מאוד'));
  assert.equal(list.body.keepDays, 60);
});

test('רק מנהלים רואים את השאלות, מקובצות לפי כמה פעמים נשאלו, ומוחקים אותן', async () => {
  const user = await signUp();
  for (const text of ['מתי פותחים את הבריכה?', 'מתי פותחים את הבריכה', 'מתי  פותחים את הבריכה?!', 'יש קזינו?']) {
    await user.as('post', '/api/helper/unanswered').send({ text });
  }

  assert.equal((await user.as('get', '/api/helper/admin/unanswered')).status, 404);
  assert.equal((await user.as('delete', '/api/helper/admin/unanswered?all=1')).status, 404);

  const admin = await boss();
  const list = (await admin.as('get', '/api/helper/admin/unanswered')).body;
  const pool = list.groups.find((g) => g.key === 'מתי פותחים את הבריכה');
  assert.equal(pool.count, 3);
  assert.equal(list.groups[0].key, pool.key);
  assert.equal(list.groups.find((g) => g.key === 'יש קזינו').count, 1);

  assert.equal((await admin.as('delete', '/api/helper/admin/unanswered')).status, 400);
  assert.equal((await admin.as('delete', `/api/helper/admin/unanswered?key=${encodeURIComponent(pool.key)}`)).status, 200);
  const after = (await admin.as('get', '/api/helper/admin/unanswered')).body;
  assert.ok(!after.groups.some((g) => g.key === pool.key));
  assert.ok(after.groups.some((g) => g.key === 'יש קזינו'));

  assert.equal((await admin.as('delete', '/api/helper/admin/unanswered?all=1')).status, 200);
  assert.equal((await admin.as('get', '/api/helper/admin/unanswered')).body.total, 0);
});

test('מנהל ממלא פרטים כלליים, וכל משתמש רואה את תחנת ההתכנסות של החדר שלו בלבד', async () => {
  const admin = await boss();
  const guest = await signUp({ firstName: 'דנה' }); // חדר 12001 בנתונים לדוגמה
  const other = await signUp({ firstName: 'מאיה' }); // חדר 12003

  assert.equal((await guest.as('get', '/api/helper/admin/details')).status, 404);
  assert.equal((await guest.as('put', '/api/helper/admin/details').send({ shipEmergency: '911' })).status, 404);

  const empty = (await guest.as('get', '/api/helper/info')).body;
  assert.deepEqual({ ...empty, family: undefined }, { shipEmergency: '', portAgents: {}, musterStation: '', family: undefined });

  const put = (body) => admin.as('put', '/api/helper/admin/details').send(body);
  assert.equal((await put({ shipEmergency: 'שלוחה תשע' })).status, 400);
  assert.equal((await put({ shipEmergency: '1' })).status, 400);
  assert.equal((await put({ portAgents: { rome: '+30 1234567' } })).status, 400);
  assert.equal((await put({ portAgents: { santorini: 'abc' } })).status, 400);
  assert.equal((await put({ musterStations: { 99999: 'C' } })).status, 400);
  assert.equal((await put({ musterStations: { 12001: 'א'.repeat(41) } })).status, 400);

  const saved = await put({
    shipEmergency: ' 911 ',
    portAgents: { santorini: '+30 22860 12345', naples: '' },
    musterStations: { 12001: 'C, סיפון 4' },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.shipEmergency, '911');
  assert.deepEqual(saved.body.portAgents, { santorini: '+30 22860 12345' });
  assert.deepEqual(saved.body.ports, ['santorini', 'kusadasi', 'mykonos', 'naples']);
  assert.equal(saved.body.cabins.find((c) => c.number === '12001').musterStation, 'C, סיפון 4');

  const mine = (await guest.as('get', '/api/helper/info')).body;
  assert.equal(mine.shipEmergency, '911');
  assert.deepEqual(mine.portAgents, { santorini: '+30 22860 12345' });
  assert.equal(mine.musterStation, 'C, סיפון 4');
  assert.equal((await other.as('get', '/api/helper/info')).body.musterStation, '');

  // שדה ריק מוחק
  await put({ shipEmergency: '', portAgents: {}, musterStations: { 12001: '' } });
  const cleared = (await guest.as('get', '/api/helper/info')).body;
  assert.equal(cleared.shipEmergency, '');
  assert.equal(cleared.musterStation, '');
});

test('הטלפונים והביטוח של משפחה נראים רק לבני המשפחה', async () => {
  const admin = await boss();
  const relative = await signUp({ lastName: 'אלון' });
  const outsider = await signUp({ lastName: 'ברק' });
  const nobody = await signUp({ lastName: 'בלי משפחה' });

  const put = (who, body) => who.as('put', '/api/helper/admin/family').send(body);
  assert.equal((await put(relative, { phones: [] })).status, 404);
  assert.equal((await put(admin, { phones: [{ name: 'אבא', number: '' }] })).status, 400);
  assert.equal((await put(admin, { phones: [{ name: '', number: '+972 50 000 0000' }] })).status, 400);
  assert.equal((await put(admin, { phones: [{ name: 'אבא', number: 'טלפון' }] })).status, 400);
  assert.equal((await put(admin, { insuranceLine: 'x' })).status, 400);
  const many = Array.from({ length: 13 }, (_, i) => ({ name: `מספר ${i}`, number: '+972 50 000 0000' }));
  assert.equal((await put(admin, { phones: many })).status, 400);

  const saved = await put(admin, {
    insuranceLine: '+972 3 000 0000',
    phones: [{ name: 'אבא', number: '+972 50 111 1111' }, { name: '', number: '' }, { name: 'אמא', number: '+972 50 222 2222' }],
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.family.key, 'alon');
  assert.deepEqual(saved.body.family.phones, [{ name: 'אבא', number: '+972 50 111 1111' }, { name: 'אמא', number: '+972 50 222 2222' }]);

  const mine = (await relative.as('get', '/api/helper/info')).body;
  assert.equal(mine.family.insuranceLine, '+972 3 000 0000');
  assert.equal(mine.family.phones.length, 2);

  const theirs = await outsider.as('get', '/api/helper/info');
  assert.deepEqual(theirs.body.family, { insuranceLine: '', phones: [] });
  assert.ok(!JSON.stringify(theirs.body).includes('111 1111'));
  assert.equal((await nobody.as('get', '/api/helper/info')).body.family, null);

  // מנהל משפחה (לא מנהל אתר) מעדכן רק את המשפחה שלו
  const barakAdmin = await signUp({ lastName: 'ברק' });
  await User.updateOne({ email: barakAdmin.email }, { isAdmin: true });
  await put(barakAdmin, { phones: [{ name: 'סבא', number: '+972 50 333 3333' }] });
  assert.equal((await outsider.as('get', '/api/helper/info')).body.family.phones[0].name, 'סבא');
  assert.equal((await relative.as('get', '/api/helper/info')).body.family.phones[0].name, 'אבא');

  // מנהל בלי משפחה
  const lonely = await signUp({ lastName: 'בודד' });
  await User.updateOne({ email: lonely.email }, { isAdmin: true });
  assert.equal((await put(lonely, { phones: [] })).status, 400);
  assert.equal((await lonely.as('get', '/api/helper/admin/details')).body.family, null);
});
