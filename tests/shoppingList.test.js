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
