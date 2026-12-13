// המעבר לטיול במסד: יוצר את ההפלגה כטיול הראשון (מ-utils/tripSchedule.json) ומשייך אליה את כל הנתונים הקיימים.
// אפשר להריץ שוב: טיול קיים לא נדרס, ורק נתונים בלי טיול מתעדכנים. למשתמשים לא משתנה כלום.
//
//   node scripts/migrate-trip.js                              # בדיקה בלבד: מה היה קורה, בלי לשנות את המסד
//   node scripts/migrate-trip.js --apply --i-have-a-backup    # מריץ את המעבר
//
// לפני --apply צריך גיבוי של המסד. הדרך הפשוטה: ב-GitHub, Actions → Migrate trip → Run workflow.
// ה-workflow שומר גיבוי מוצפן (כמו הגיבוי הלילי) ורק אחריו מריץ את הסקריפט.
// מתחבר ל-MONGO_URI מ-.env או מהסביבה. מדפיס רק מספרים, לא נתונים
require('dotenv').config();
const mongoose = require('mongoose');
const { migrateToTrips } = require('../utils/tripMigration');

const args = process.argv.slice(2);
const apply = args.includes('--apply');

const main = async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
  if (apply && !args.includes('--i-have-a-backup')) {
    throw new Error('Take a database backup first, then run again with --apply --i-have-a-backup');
  }
  await mongoose.connect(process.env.MONGO_URI);
  const report = await migrateToTrips({ apply });
  const { trip } = report;
  console.log(apply ? 'Migration applied' : 'Dry run (nothing was changed)');
  console.log(`Trip ${trip.slug}: ${trip.created ? 'created' : trip.existed ? 'already in the database' : 'would be created'}${trip.primary ? ' (primary)' : ''}`);
  for (const [name, c] of Object.entries(report.collections)) {
    const after = apply ? `, updated ${c.updated}, left without trip ${c.leftWithoutTrip}` : '';
    console.log(`  ${name}: ${c.total} documents, ${c.withoutTrip} without a trip${after}`);
  }
  const left = Object.values(report.collections).reduce((n, c) => n + (c.leftWithoutTrip || 0), 0);
  // מה שנוצר באתר בזמן ההרצה, לפני שהשרת טען את הטיול, משויך לטיול בשרת עצמו (utils/currentTrip.js) תוך כמה דקות
  if (apply && left) console.warn(`${left} documents were added while the migration ran. The server assigns them to the trip within 5 minutes.`);
};

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
