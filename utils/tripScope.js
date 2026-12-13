const mongoose = require('mongoose');
const currentTrip = require('./currentTrip');
const { tripStore } = require('./tripContext');

// פלאגין ל-mongoose: כל נתון של טיול (משפחה, אירוע, משימה, תמונה...) שייך לטיול בשדה trip.
// - נתונים חדשים מקבלים את הטיול הנוכחי לבד (ביצירה, ב-upsert וב-bulkWrite), כך שאף נתיב לא צריך לזכור את זה.
// - בתוך בקשה של משתמש (או עבודת רקע של טיול, utils/tripContext.js) כל שאילתה, עדכון ומחיקה מסוננים
//   לטיול של הבקשה בלבד. כך משתמש לא יכול לראות או לשנות נתונים של טיול שהוא לא חבר בו, גם אם שלח
//   מזהה של אירוע או תמונה מטיול אחר. הסינון נקבע כאן במקום אחד, ולא בכל נתיב.
// - מחוץ לבקשה (הפעלת השרת, סקריפטים) אין סינון. שאילתה שצריכה את כל הטיולים בתוך בקשה מסמנת
//   allTrips: true באפשרויות (Model.find().setOptions({ allTrips: true })).
// כל עוד אין טיול במסד (לפני סקריפט המעבר, ובבדיקות הישנות) אין סינון והשדה נשאר ריק

const hasTrip = (obj) => Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, 'trip');

// הטיול שהשאילתות מסוננות אליו עכשיו, או null (אין הקשר של טיול, או שאין טיול במסד)
const scopeId = () => (tripStore() ? currentTrip.id() : null);

// מוסיף את הטיול ל-update של upsert, רק למסמך שנוצר ($setOnInsert), ורק כשהשאילתה או ה-update לא קובעים טיול
const withTrip = (filter, update, tripId) => {
  if (!tripId || !update || Array.isArray(update) || hasTrip(filter)) return update;
  if (hasTrip(update) || hasTrip(update.$set) || hasTrip(update.$setOnInsert) || hasTrip(update.$unset)) return update;
  const isOperators = Object.keys(update).some((k) => k.startsWith('$'));
  // update בלי אופרטורים ($set וכו') הוא כמו $set
  if (!isOperators) return { ...update, trip: tripId };
  return { ...update, $setOnInsert: { ...(update.$setOnInsert || {}), trip: tripId } };
};

// הסינון לטיול של ההקשר: גובר על כל trip שבשאילתה
const scoped = (filter, scope) => (scope ? { ...(filter || {}), trip: scope } : filter);

// tripId: הטיול שמסמנים בו נתונים חדשים. scope: הטיול שמסננים אליו (בתוך הקשר), או null
const withTripOps = (ops, tripId, scope = null) => {
  if (!tripId && !scope) return ops;
  return ops.map((op) => {
    if (op.insertOne?.document) {
      if (scope) return { insertOne: { ...op.insertOne, document: { ...op.insertOne.document, trip: scope } } };
      if (!hasTrip(op.insertOne.document)) return { insertOne: { ...op.insertOne, document: { ...op.insertOne.document, trip: tripId } } };
      return op;
    }
    for (const kind of ['updateOne', 'updateMany']) {
      if (!op[kind]) continue;
      if (!scope && !op[kind].upsert) return op;
      const filter = scoped(op[kind].filter, scope);
      const update = op[kind].upsert ? withTrip(filter, op[kind].update, tripId) : op[kind].update;
      return { [kind]: { ...op[kind], filter, update } };
    }
    if (op.replaceOne) {
      if (!scope && !op.replaceOne.upsert) return op;
      const filter = scoped(op.replaceOne.filter, scope);
      const replacement = scope || (op.replaceOne.upsert && !hasTrip(op.replaceOne.replacement))
        ? { ...op.replaceOne.replacement, trip: scope || tripId }
        : op.replaceOne.replacement;
      return { replaceOne: { ...op.replaceOne, filter, replacement } };
    }
    for (const kind of ['deleteOne', 'deleteMany']) {
      if (op[kind]) return scope ? { [kind]: { ...op[kind], filter: scoped(op[kind].filter, scope) } } : op;
    }
    return op;
  });
};

const QUERY_HOOKS = [
  'find', 'findOne', 'countDocuments', 'distinct', 'updateOne', 'updateMany', 'replaceOne',
  'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace',
];

const tripScope = (schema) => {
  schema.add({ trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', index: true } });

  schema.pre('save', function setTrip() {
    const scope = scopeId();
    if (this.isNew && scope) this.trip = scope;
    else if (this.isNew && !this.trip && currentTrip.id()) this.trip = currentTrip.id();
  });

  // סינון לטיול של ההקשר
  schema.pre(QUERY_HOOKS, { document: false, query: true }, function limitToTrip() {
    const scope = scopeId();
    if (!scope || this.getOptions().allTrips) return;
    this.where({ trip: scope });
  });

  schema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], { document: false, query: true }, function setTripOnUpsert() {
    if (!this.getOptions().upsert) return;
    const update = withTrip(this.getFilter(), this.getUpdate(), currentTrip.id());
    if (update !== this.getUpdate()) this.setUpdate(update);
  });

  schema.pre('aggregate', function limitAggregate() {
    const scope = scopeId();
    if (!scope || this.options?.allTrips) return;
    this.pipeline().unshift({ $match: { trip: new mongoose.Types.ObjectId(String(scope)) } });
  });

  schema.pre('insertMany', function setTripOnInsert(docs) {
    const scope = scopeId();
    const tripId = scope || currentTrip.id();
    if (!tripId) return;
    for (const doc of [].concat(docs || [])) {
      if (doc && (scope || !doc.trip)) doc.trip = tripId;
    }
  });

  schema.pre('bulkWrite', function setTripOnBulk(ops) {
    if (!Array.isArray(ops)) return;
    // משנים את הרשימה עצמה, כי mongoose שולח את אותו מערך למסד
    ops.splice(0, ops.length, ...withTripOps(ops, currentTrip.id(), scopeId()));
  });
};

module.exports = { tripScope, withTrip, withTripOps, scopeId };
