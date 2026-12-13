const { test } = require('node:test');
const assert = require('node:assert/strict');
const { withTrip, withTripOps } = require('../utils/tripScope');

// איך הטיול נכנס לנתונים חדשים ב-upsert וב-bulkWrite. בלי מסד, כך שאין צורך ב-helpers
const TRIP = '64b000000000000000000001';

test('upsert מקבל את הטיול רק במסמך חדש, ולא דורס טיול שכבר נקבע', () => {
  assert.deepEqual(withTrip({ key: 'a' }, { $set: { label: 'x' } }, TRIP), { $set: { label: 'x' }, $setOnInsert: { trip: TRIP } });
  assert.deepEqual(
    withTrip({ key: 'a' }, { $set: { label: 'x' }, $setOnInsert: { createdAt: 1 } }, TRIP),
    { $set: { label: 'x' }, $setOnInsert: { createdAt: 1, trip: TRIP } },
  );
  // update בלי אופרטורים הוא $set
  assert.deepEqual(withTrip({}, { label: 'x' }, TRIP), { label: 'x', trip: TRIP });
  // כבר יש טיול בשאילתה או ב-update, או שאין טיול נוכחי: בלי שינוי
  const update = { $set: { label: 'x' } };
  assert.equal(withTrip({ trip: 'other' }, update, TRIP), update);
  assert.equal(withTrip({}, { $set: { trip: 'other' } }, TRIP).$set.trip, 'other');
  assert.equal(withTrip({}, update, null), update);
  // pipeline לא נוגעים
  const pipeline = [{ $set: { a: 1 } }];
  assert.equal(withTrip({}, pipeline, TRIP), pipeline);
});

test('bulkWrite: הוספה ו-upsert מקבלים את הטיול, עדכון רגיל לא', () => {
  const ops = [
    { insertOne: { document: { title: 'a' } } },
    { updateOne: { filter: { systemKey: 'k' }, update: { $set: { title: 'b' } }, upsert: true } },
    { updateOne: { filter: { systemKey: 'j' }, update: { $set: { title: 'c' } } } },
    { deleteOne: { filter: { systemKey: 'z' } } },
  ];
  const out = withTripOps(ops, TRIP);
  assert.equal(out[0].insertOne.document.trip, TRIP);
  assert.equal(out[1].updateOne.update.$setOnInsert.trip, TRIP);
  assert.equal(out[1].updateOne.upsert, true);
  assert.equal(out[2], ops[2]);
  assert.equal(out[3], ops[3]);
  assert.equal(withTripOps(ops, null), ops);
});
