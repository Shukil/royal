// טוען את נתוני הטיול האישיים (משפחות, חדרים, טיסות) למסד הנתונים.
// הנתונים לא נשמרים בקוד כי המאגר ציבורי.
//
//   node scripts/seed-trip-data.js                 # trip-data.json, ואם אין - trip-data.example.json
//   node scripts/seed-trip-data.js path/to/file.json
//   node scripts/seed-trip-data.js file.json --add-only   # לא דורס נתונים שכבר במסד
//
// מתחבר ל-MONGO_URI מ-.env או מהסביבה. מדפיס רק כמה רשומות נכתבו, לא את הנתונים עצמם
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { importTripData } = require('../utils/tripData');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const addOnly = args.includes('--add-only');
const fileArg = args.find((a) => !a.startsWith('--'));
const real = path.join(ROOT, 'trip-data.json');
const file = fileArg ? path.resolve(fileArg) : fs.existsSync(real) ? real : path.join(ROOT, 'trip-data.example.json');

const main = async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  await mongoose.connect(process.env.MONGO_URI);
  const counts = await importTripData(data, { overwrite: !addOnly });
  console.log(`Loaded ${path.basename(file)}: ${counts.families} families, ${counts.cabins} cabins, ${counts.flights} flights written`);
};

main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
