const Trip = require('../models/Trip');
const fileTrip = require('./tripSchedule.json');
const { validateTrip } = require('./tripDefinition');

// יצירת הטיול הראשון במסד מ-utils/tripSchedule.json (בבדיקות. במסד האמיתי זה קרה ב-13.12.2026),
// ומשייך אליו את כל הנתונים שכבר קיימים. אפשר להריץ שוב ושוב: טיול קיים לא נדרס,
// ורק נתונים שעוד אין להם טיול מקבלים אותו. בלי apply רק מדווח מה היה קורה, בלי לשנות כלום

// כל האוספים שהנתונים שלהם שייכים לטיול (עם utils/tripScope.js)
const TRIP_MODELS = [
  'Family', 'Cabin', 'CabinTask', 'Event', 'EventComment', 'Task', 'PlanItem', 'PortDay', 'ShipClock',
  'Poll', 'Announcement', 'HelperInfo', 'JournalNote', 'JournalPhoto', 'UnansweredQuestion',
];
const models = () => TRIP_MODELS.map((name) => require(`../models/${name}`));

// נתונים בלי טיול (השדה חסר או null)
const NO_TRIP = { trip: null };

// משייך לטיול את כל מה שעוד לא שייך לאף טיול. מחזיר כמה עודכנו בכל אוסף
const assignTrip = async (tripId) => {
  const counts = {};
  for (const Model of models()) {
    const res = await Model.updateMany(NO_TRIP, { $set: { trip: tripId } });
    counts[Model.modelName] = res.modifiedCount;
  }
  return counts;
};

const migrateToTrips = async ({ apply = false, source = fileTrip } = {}) => {
  const errors = validateTrip(source);
  if (errors.length) throw new Error(`הטיול בקובץ לא תקין:\n${errors.join('\n')}`);

  const report = { apply, trip: { slug: source.slug, existed: false, created: false, primary: false }, collections: {} };
  let trip = await Trip.findOne({ slug: source.slug });
  report.trip.existed = Boolean(trip);

  if (!trip && apply) {
    // הטיול הראשון במסד הוא הטיול הראשי (זה שהאתר מציג)
    const hasPrimary = await Trip.exists({ primary: true });
    const { slug, name, kind, ship, days, systemEvents, systemTasks } = source;
    trip = await Trip.create({ slug, name, kind, ship, days, systemEvents, systemTasks, primary: !hasPrimary });
    report.trip.created = true;
  }
  report.trip.primary = Boolean(trip?.primary);

  for (const Model of models()) {
    report.collections[Model.modelName] = { total: await Model.estimatedDocumentCount(), withoutTrip: await Model.countDocuments(NO_TRIP) };
  }
  if (apply) {
    const updated = await assignTrip(trip._id);
    for (const [name, n] of Object.entries(updated)) {
      report.collections[name].updated = n;
      report.collections[name].leftWithoutTrip = await require(`../models/${name}`).countDocuments(NO_TRIP);
    }
  }
  return report;
};

module.exports = { migrateToTrips, assignTrip, TRIP_MODELS };
