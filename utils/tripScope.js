const mongoose = require('mongoose');
const currentTrip = require('./currentTrip');

// פלאגין ל-mongoose: כל נתון של הטיול (משפחה, אירוע, משימה, תמונה...) שייך לטיול בשדה trip.
// נתונים חדשים מקבלים את הטיול הנוכחי לבד (ביצירה, ב-upsert וב-bulkWrite), כך שאף נתיב לא צריך לזכור את זה.
// כל עוד אין טיול במסד (לפני סקריפט המעבר) השדה נשאר ריק, וסקריפט המעבר ממלא אותו לכל מה שכבר קיים.
// השאילתות עדיין לא מסננות לפי טיול: יש טיול אחד. הסינון ייכנס כשיהיו כמה טיולים

const hasTrip = (obj) => Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, 'trip');

// מוסיף את הטיול ל-update של upsert, רק למסמך שנוצר ($setOnInsert), ורק כשהשאילתה או ה-update לא קובעים טיול
const withTrip = (filter, update, tripId) => {
  if (!tripId || !update || Array.isArray(update) || hasTrip(filter)) return update;
  if (hasTrip(update) || hasTrip(update.$set) || hasTrip(update.$setOnInsert) || hasTrip(update.$unset)) return update;
  const isOperators = Object.keys(update).some((k) => k.startsWith('$'));
  // update בלי אופרטורים ($set וכו') הוא כמו $set
  if (!isOperators) return { ...update, trip: tripId };
  return { ...update, $setOnInsert: { ...(update.$setOnInsert || {}), trip: tripId } };
};

const withTripOps = (ops, tripId) => {
  if (!tripId) return ops;
  return ops.map((op) => {
    if (op.insertOne?.document && !hasTrip(op.insertOne.document)) {
      return { insertOne: { ...op.insertOne, document: { ...op.insertOne.document, trip: tripId } } };
    }
    for (const kind of ['updateOne', 'updateMany']) {
      if (op[kind]?.upsert) return { [kind]: { ...op[kind], update: withTrip(op[kind].filter, op[kind].update, tripId) } };
    }
    if (op.replaceOne?.upsert && !hasTrip(op.replaceOne.replacement)) {
      return { replaceOne: { ...op.replaceOne, replacement: { ...op.replaceOne.replacement, trip: tripId } } };
    }
    return op;
  });
};

const tripScope = (schema) => {
  schema.add({ trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', index: true } });

  schema.pre('save', function setTrip() {
    if (this.isNew && !this.trip && currentTrip.id()) this.trip = currentTrip.id();
  });

  schema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], function setTripOnUpsert() {
    if (!this.getOptions().upsert) return;
    const update = withTrip(this.getFilter(), this.getUpdate(), currentTrip.id());
    if (update !== this.getUpdate()) this.setUpdate(update);
  });

  schema.pre('insertMany', function setTripOnInsert(docs) {
    const tripId = currentTrip.id();
    if (!tripId) return;
    for (const doc of [].concat(docs || [])) {
      if (doc && !doc.trip) doc.trip = tripId;
    }
  });

  schema.pre('bulkWrite', function setTripOnBulk(ops) {
    const tripId = currentTrip.id();
    if (!tripId || !Array.isArray(ops)) return;
    // משנים את הרשימה עצמה, כי mongoose שולח את אותו מערך למסד
    ops.splice(0, ops.length, ...withTripOps(ops, tripId));
  });
};

module.exports = { tripScope, withTrip, withTripOps };
