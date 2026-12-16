const Trip = require('../models/Trip');
const fileTrip = require('./tripSchedule.json');
const { validateTrip } = require('./tripDefinition');

// הטיול הראשי (ההפלגה) במסד. השרת קורא לזה בהפעלה, לפני שהוא טוען את הטיול (utils/currentTrip.js).
// במסד שכבר יש בו טיול ראשי (כמו במסד האמיתי מאז 13.12.2026) לא נוגעים בכלום.
// במסד חדש (בבדיקות, או בהתקנה חדשה) ההפלגה נוצרת מ-utils/tripSchedule.json, וכל מה שכבר נטען
// למסד בלי טיול (משפחות, חדרים, אירועים קבועים וכו') משויך אליה

// כל האוספים שהנתונים שלהם שייכים לטיול (עם utils/tripScope.js)
const TRIP_MODELS = [
  'Family', 'Cabin', 'CabinTask', 'Event', 'EventComment', 'Task', 'PlanItem', 'PortDay', 'ShipClock',
  'Poll', 'Announcement', 'HelperInfo', 'JournalNote', 'JournalPhoto', 'UnansweredQuestion',
];

// מחזיר { tripId, created }
const ensurePrimaryTrip = async (source = fileTrip) => {
  const existing = await Trip.findOne({ primary: true }).select('_id').lean();
  if (existing) return { tripId: existing._id, created: false };

  const errors = validateTrip(source);
  if (errors.length) throw new Error(`הטיול בקובץ לא תקין:\n${errors.join('\n')}`);
  const { slug, name, kind, ship, days, systemEvents, systemTasks } = source;
  const trip = await Trip.create({ slug, name, kind, ship, days, systemEvents, systemTasks, primary: true });
  for (const model of TRIP_MODELS) {
    await require(`../models/${model}`).updateMany({ trip: null }, { $set: { trip: trip._id } });
  }
  return { tripId: trip._id, created: true };
};

module.exports = { ensurePrimaryTrip, TRIP_MODELS };
