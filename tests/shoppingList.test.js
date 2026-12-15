const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');

test('רשימת המזכרות דורשת התחברות', async () => {
  assert.equal((await api().get('/api/shopping-list')).status, 401);
  assert.equal((await api().put('/api/shopping-list').send({ items: [] })).status, 401);
});

test('רשימת המזכרות אישית לכל משתמש, עם למי ובאיזה יום', async () => {
  const me = await signUp();
  const other = await signUp();
  assert.deepEqual((await me.as('get', '/api/shopping-list')).body.items, []);

  const saved = await me.as('put', '/api/shopping-list').send({
    items: [
      { text: '  מגנט  ', forWhom: ' סבתא ', day: 'santorini', bought: true },
      { text: 'שמן זית', day: '' },
    ],
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.items.length, 2);
  assert.deepEqual(
    saved.body.items.map(({ text, forWhom, day, bought }) => ({ text, forWhom, day, bought })),
    [
      { text: 'מגנט', forWhom: 'סבתא', day: 'santorini', bought: true },
      { text: 'שמן זית', forWhom: '', day: '', bought: false },
    ],
  );
  assert.ok(saved.body.items[0].id);

  assert.equal((await me.as('get', '/api/shopping-list')).body.items.length, 2);
  assert.deepEqual((await other.as('get', '/api/shopping-list')).body.items, []);
});

test('רשימת המזכרות דוחה פריט ריק, יום שלא בטיול ויום בים', async () => {
  const me = await signUp();
  const put = (items) => me.as('put', '/api/shopping-list').send({ items });
  assert.equal((await put([{ text: ' ' }])).status, 400);
  assert.equal((await put([{ text: 'x', day: 'paris' }])).status, 400);
  assert.equal((await put([{ text: 'x', day: 'sea-1' }])).status, 400);
  assert.equal((await put([{ text: 'א'.repeat(121) }])).status, 400);
  assert.equal((await put('nope')).status, 400);
});

const User = require('../models/User');
const inFamily = async (family) => {
  const u = await signUp({ firstName: `בודק${family}` });
  await User.updateOne({ _id: u.user.id }, { family });
  return u;
};

test('רשימה משותפת למשפחה: כל בני המשפחה רואים, מוסיפים ומסמנים, ומשפחה אחרת לא', async () => {
  const dana = await inFamily('alon');
  const roni = await inFamily('alon');
  const other = await inFamily('barak');
  const lonely = await signUp();
  await User.updateOne({ _id: lonely.user.id }, { family: null });

  assert.deepEqual((await lonely.as('get', '/api/shopping-list/family')).body, { items: [], family: null });
  assert.equal((await lonely.as('post', '/api/shopping-list/family').send({ text: 'מגנט' })).status, 400);

  const added = await dana.as('post', '/api/shopping-list/family').send({ text: ' שמן זית ', forWhom: 'סבתא', day: 'santorini' });
  assert.equal(added.status, 201);
  const [item] = added.body.items;
  assert.equal(item.text, 'שמן זית');
  assert.equal(item.addedBy, 'בודקalon');

  const seen = await roni.as('get', '/api/shopping-list/family');
  assert.equal(seen.body.family, 'alon');
  assert.deepEqual(seen.body.items.map((i) => i.text), ['שמן זית']);
  assert.deepEqual((await other.as('get', '/api/shopping-list/family')).body.items, []);

  const bought = await roni.as('put', `/api/shopping-list/family/${item.id}`).send({ bought: true });
  assert.equal(bought.body.items[0].bought, true);
  assert.equal(bought.body.items[0].boughtBy, 'בודקalon');
  // הרשימה האישית לא משתנה
  assert.deepEqual((await roni.as('get', '/api/shopping-list')).body.items, []);

  assert.equal((await other.as('put', `/api/shopping-list/family/${item.id}`).send({ bought: false })).status, 404);
  assert.equal((await other.as('delete', `/api/shopping-list/family/${item.id}`)).status, 404);
  assert.equal((await dana.as('put', `/api/shopping-list/family/${item.id}`).send({ day: 'nowhere' })).status, 400);
  assert.equal((await dana.as('post', '/api/shopping-list/family').send({ text: '   ' })).status, 400);

  const removed = await dana.as('delete', `/api/shopping-list/family/${item.id}`);
  assert.deepEqual(removed.body.items, []);
});
