// המעבר לחברות בטיולים: כל המשתמשים הקיימים נעשים חברים בהפלגה (הטיול הראשי) עם הפרטים שלהם,
// והאינדקסים הייחודיים הישנים מוחלפים באינדקסים לכל טיול בנפרד (utils/memberMigration.js).
// צריך שהמעבר לטיול (scripts/migrate-trip.js) כבר רץ. אפשר להריץ שוב: מי שכבר חבר לא משתנה.
//
//   node scripts/migrate-members.js                              # בדיקה בלבד: מה היה קורה, בלי לשנות את המסד
//   node scripts/migrate-members.js --apply --i-have-a-backup    # מריץ את המעבר
//
// לפני --apply צריך גיבוי של המסד. הדרך הפשוטה: ב-GitHub, Actions → Migrate members → Run workflow.
// ה-workflow שומר גיבוי מוצפן (כמו הגיבוי הלילי) ורק אחריו מריץ את הסקריפט.
// מתחבר ל-MONGO_URI מ-.env או מהסביבה. מדפיס רק מספרים, לא נתונים
require('dotenv').config();
const mongoose = require('mongoose');
const { migrateMembers } = require('../utils/memberMigration');

const args = process.argv.slice(2);
const apply = args.includes('--apply');

const main = async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
  if (apply && !args.includes('--i-have-a-backup')) {
    throw new Error('Take a database backup first, then run again with --apply --i-have-a-backup');
  }
  // האינדקסים נוצרים בסקריפט עצמו, אחרי בדיקת הישנים
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: false });
  const report = await migrateMembers({ apply });
  console.log(apply ? 'Migration applied' : 'Dry run (nothing was changed)');
  console.log(`Primary trip: ${report.trip}`);
  console.log(`Users: ${report.users}, without a trip membership: ${report.withoutMembership}${apply ? `, memberships created: ${report.created}` : ''}`);
  for (const [name, i] of Object.entries(report.indexes)) {
    const state = i.legacy ? (apply ? (i.dropped ? 'old unique index replaced' : 'old unique index kept') : 'old unique index would be replaced') : 'already per trip';
    console.log(`  ${name}: ${state}`);
  }
};

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
