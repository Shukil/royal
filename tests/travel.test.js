const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');

// טיסות ולינה של הטיול (routes/travel.js): כל משפחה מוסיפה את שלה, כולם רואים,
// ועורכים רק בני המשפחה (ומנהלי הטיול). הבדיקות רצות לפי הסדר

const flight = { kind: 'flight', title: 'אל על LY381', from: 'תל אביב', to: 'רומא', date: '2027-08-11', time: '06:30', endTime: '09:45', confirmation: 'ABC123' };
const stay = { kind: 'stay', title: 'Hotel Artemide', address: 'Via Nazionale 22, Roma', date: '2027-08-11', endDate: '2027-08-12', time: '15:00' };

let tamar;
let noam;
let dana;

test('טיסות ולינה דורשות התחברות', async () => {
  assert.equal((await api().get('/api/travel')).status, 401);
});

test('משפחה מוסיפה טיסה ולינה, וכל הטיול רואה אותן', async () => {
  tamar = await signUp({ firstName: 'תמר', lastName: 'ברק' });
  noam = await signUp({ firstName: 'נועם', lastName: 'ברק' });
  dana = await signUp({ firstName: 'דנה', lastName: 'אלון' });

  const a = await tamar.as('post', '/api/travel').send(flight);
  assert.equal(a.status, 201, JSON.stringify(a.body));
  const b = await tamar.as('post', '/api/travel').send(stay);
  assert.equal(b.status, 201, JSON.stringify(b.body));
  assert.deepEqual(b.body.items.map((i) => i.kind), ['flight', 'stay']);
  assert.equal(b.body.items[0].family, 'barak');
  assert.equal(b.body.items[0].familyLabel, 'משפחת ברק');
  assert.equal(b.body.items[0].mine, true);

  // בן אותה משפחה רואה ועורך
  const forNoam = (await noam.as('get', '/api/travel')).body.items;
  assert.equal(forNoam.length, 2);
  assert.ok(forNoam.every((i) => i.mine && i.canEdit));

  // משפחה אחרת רואה, אבל לא עורכת
  const forDana = (await dana.as('get', '/api/travel')).body.items;
  assert.equal(forDana.length, 2);
  assert.ok(forDana.every((i) => !i.mine && !i.canEdit));
  const id = forDana[0].id;
  assert.equal((await dana.as('put', `/api/travel/${id}`).send({ ...flight, title: 'אחר' })).status, 403);
  assert.equal((await dana.as('delete', `/api/travel/${id}`)).status, 403);
});

test('עריכה ומחיקה בידי בן המשפחה', async () => {
  const items = (await noam.as('get', '/api/travel')).body.items;
  const fl = items.find((i) => i.kind === 'flight');
  const res = await noam.as('put', `/api/travel/${fl.id}`).send({ ...flight, time: '07:10' });
  assert.equal(res.status, 200);
  assert.equal(res.body.items.find((i) => i.id === fl.id).time, '07:10');

  const st = items.find((i) => i.kind === 'stay');
  const del = await noam.as('delete', `/api/travel/${st.id}`);
  assert.equal(del.status, 200);
  assert.deepEqual(del.body.items.map((i) => i.kind), ['flight']);
});

test('קלט לא תקין נדחה עם הודעה ברורה', async () => {
  const bad = async (body) => (await tamar.as('post', '/api/travel').send(body)).body.message;
  assert.equal(await bad({ ...flight, kind: 'boat' }), 'יש לבחור טיסה או לינה');
  assert.equal(await bad({ ...flight, title: '' }), 'יש לכתוב את הטיסה (למשל: אל על LY381)');
  assert.equal(await bad({ ...flight, date: '2027-02-30' }), 'יש לבחור את תאריך הטיסה');
  assert.equal(await bad({ ...flight, time: '25:00' }), 'השעה אינה תקינה');
  assert.equal(await bad({ ...stay, endDate: '' }), 'יש לבחור את תאריך היציאה');
  assert.equal(await bad({ ...stay, endDate: '2027-08-11' }), 'תאריך היציאה צריך להיות אחרי תאריך הכניסה');
  assert.equal(await bad({ ...flight, endDate: '2027-08-10' }), 'הנחיתה לא יכולה להיות לפני ההמראה');
  assert.equal((await tamar.as('put', '/api/travel/nope').send(flight)).status, 404);
});
