const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');

test('הצ׳ק ליסט דורש התחברות', async () => {
  assert.equal((await api().get('/api/personal-checklist')).status, 401);
  assert.equal((await api().put('/api/personal-checklist').send({ items: [] })).status, 401);
});

test('משתמש חדש מקבל את רשימת ברירת המחדל', async () => {
  const user = await signUp();
  const res = await user.as('get', '/api/personal-checklist');
  assert.equal(res.status, 200);
  assert.equal(res.body.isDefault, true);
  assert.ok(res.body.items.length > 0);
  res.body.items.forEach((item, i) => {
    assert.equal(item.id, `default-${i}`);
    assert.equal(item.done, false);
    assert.ok(item.text);
  });
});

test('שמירת הרשימה: אישית לכל משתמש, וחזרה לברירת המחדל', async () => {
  const user = await signUp();
  const other = await signUp();

  const saved = await user.as('put', '/api/personal-checklist').send({
    items: [{ text: '  דרכון  ', done: true }, { text: 'מטען', done: 0 }, { text: 'כובע' }],
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.isDefault, false);
  assert.deepEqual(saved.body.items.map(({ text, done }) => ({ text, done })), [
    { text: 'דרכון', done: true },
    { text: 'מטען', done: false },
    { text: 'כובע', done: false },
  ]);
  assert.ok(saved.body.items.every((i) => i.id && !String(i.id).startsWith('default-')));

  const again = await user.as('get', '/api/personal-checklist');
  assert.deepEqual(again.body, saved.body);
  assert.equal((await other.as('get', '/api/personal-checklist')).body.isDefault, true);

  // רשימה ריקה היא רשימה שנשמרה, לא ברירת מחדל
  const empty = await user.as('put', '/api/personal-checklist').send({ items: [] });
  assert.equal(empty.body.isDefault, false);
  assert.deepEqual(empty.body.items, []);

  const reset = await user.as('delete', '/api/personal-checklist');
  assert.equal(reset.status, 200);
  assert.equal(reset.body.isDefault, true);
  assert.equal(reset.body.items[0].id, 'default-0');
});

test('רשימה לא תקינה לא נשמרת', async () => {
  const user = await signUp();
  const bad = [
    {},
    { items: 'דרכון' },
    { items: [{ text: '' }] },
    { items: [{ text: '   ' }] },
    { items: [null] },
    { items: [{ text: 'א'.repeat(201) }] },
    { items: Array.from({ length: 101 }, (_, i) => ({ text: `פריט ${i}` })) },
  ];
  for (const body of bad) {
    const res = await user.as('put', '/api/personal-checklist').send(body);
    assert.equal(res.status, 400, JSON.stringify(body).slice(0, 80));
  }
  assert.equal((await user.as('get', '/api/personal-checklist')).body.isDefault, true);

  // בדיוק 100 פריטים זה בסדר
  const full = await user.as('put', '/api/personal-checklist')
    .send({ items: Array.from({ length: 100 }, (_, i) => ({ text: `פריט ${i}` })) });
  assert.equal(full.status, 200);
  assert.equal(full.body.items.length, 100);
});
