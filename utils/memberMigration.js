const Trip = require('../models/Trip');
const User = require('../models/User');
const TripMember = require('../models/TripMember');

// המעבר לחברות בטיולים (scripts/migrate-members.js): כל משתמש שעוד אין לו אף חברות נעשה חבר בטיול הראשי
// (ההפלגה), עם המשפחה, החדר, ההרשאות והרשימות האישיות שלו. הפרטים נשארים גם אצל המשתמש, כך שאפשר לחזור אחורה.
// אחר כך האינדקסים הייחודיים הישנים (למשל מספר חדר ייחודי בכל המסד) מוחלפים באינדקסים לכל טיול בנפרד,
// כדי ששני טיולים יוכלו לכלול חדר או אירוע קבוע עם אותו מזהה.
// אפשר להריץ שוב ושוב: מי שכבר יש לו חברות לא משתנה, ואינדקס שכבר נמחק לא נמחק שוב.
// בלי apply רק מדווח מה היה קורה, בלי לשנות כלום

// האינדקסים הישנים (בלי הטיול), לפי אוסף. האינדקסים החדשים מוגדרים במודלים עצמם
const LEGACY_INDEXES = {
  Cabin: 'number_1',
  Family: 'key_1',
  Event: 'systemKey_1',
  Task: 'systemKey_1',
  JournalNote: 'date_1_user_1',
  PortDay: 'date_1',
  ShipClock: 'date_1',
  HelperInfo: 'key_1',
};
const MEMBER_FIELDS = 'family cabinNumber isAdmin personalChecklist shoppingList readiness createdAt';

const indexNames = async (Model) => {
  try {
    return (await Model.collection.indexes()).map((i) => i.name);
  } catch (err) {
    // אוסף שעוד לא קיים: אין בו אינדקסים
    if (err.codeName === 'NamespaceNotFound' || err.code === 26) return [];
    throw err;
  }
};

const migrateMembers = async ({ apply = false } = {}) => {
  const primary = await Trip.findOne({ primary: true }).lean();
  if (!primary) throw new Error('אין עדיין טיול ראשי במסד. קודם מריצים את המעבר לטיול (scripts/migrate-trip.js)');

  const report = { apply, trip: primary.slug, users: 0, withoutMembership: 0, created: 0, indexes: {} };
  const withDocs = await TripMember.distinct('user');
  report.users = await User.estimatedDocumentCount();
  const missing = await User.find({ _id: { $nin: withDocs } }).select(MEMBER_FIELDS).lean();
  report.withoutMembership = missing.length;

  if (apply) {
    for (const u of missing) {
      const res = await TripMember.updateOne(
        { trip: primary._id, user: u._id },
        {
          $setOnInsert: {
            role: 'member',
            family: u.family ?? null,
            cabinNumber: u.cabinNumber || 'לא שויך',
            isAdmin: Boolean(u.isAdmin),
            personalChecklist: u.personalChecklist,
            shoppingList: u.shoppingList,
            readiness: u.readiness,
            joinedAt: u.createdAt || new Date(),
            removedAt: null,
          },
        },
        { upsert: true },
      );
      report.created += res.upsertedCount || 0;
    }
  }

  // קודם נוצרים האינדקסים החדשים (לכל טיול), ורק אחריהם נמחקים הישנים
  for (const [name, legacy] of Object.entries(LEGACY_INDEXES)) {
    const Model = require(`../models/${name}`);
    const before = await indexNames(Model);
    const entry = { legacy: before.includes(legacy), dropped: false };
    if (apply) {
      await Model.createIndexes();
      if (entry.legacy) {
        await Model.collection.dropIndex(legacy);
        entry.dropped = true;
      }
    }
    report.indexes[name] = entry;
  }
  if (apply) await Promise.all([Trip.createIndexes(), TripMember.createIndexes()]);
  return report;
};

module.exports = { migrateMembers, LEGACY_INDEXES };
