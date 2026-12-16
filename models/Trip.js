const mongoose = require('mongoose');

// טיול: הפרטים, הימים והשעות שהיו כתובים קודם בקוד (utils/tripSchedule.json).
// כל הנתונים של הטיול (משפחות, אירועים, משימות, תמונות...) מצביעים עליו בשדה trip (utils/tripScope.js).
// הטיול הראשון הוא ההפלגה של 2027, והוא נוצר מ-utils/tripSchedule.json בסקריפט המעבר (scripts/migrate-trip.js).
// כל עוד אין טיול במסד, השרת עובד עם הקובץ כמו קודם (utils/currentTrip.js)
const TIME = /^\d{2}:\d{2}$/;
const time = { type: String, match: TIME };

// יום בטיול. השעות (arrive, depart, boardBy) בשעון המקומי של אותו יום, ו-tz הוא ההפרש מ-UTC באותו יום.
// embark: יום העלייה לספינה. sea: יום בים. השאר הוא מה שמוצג באתר בכל יום
const daySchema = new mongoose.Schema({
  id: { type: String, required: true, trim: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  tz: { type: String, required: true, match: /^[+-]\d{2}:\d{2}$/ },
  embark: Boolean,
  sea: Boolean,
  arrive: time,
  depart: time,
  boardBy: time,
  place: { type: String, trim: true },
  emoji: String,
  country: String,
  guide: String,
  weather: String,
  kicker: { type: String, trim: true },
  note: { type: String, trim: true },
  planMargin: { type: Number, min: 0, max: 240 },
  planMarginWhy: { type: String, trim: true },
  boardByLabel: { type: String, trim: true },
  boardVerb: { type: String, trim: true },
  // המקום לתחזית מזג האוויר ולשעת השקיעה, שמנהלי האתר בחרו בדף "טיולים" (חיפוש ב-Open-Meteo)
  lat: { type: Number, min: -90, max: 90 },
  lon: { type: Number, min: -180, max: 180 },
  weatherPlace: { type: String, trim: true },
}, { _id: false });

// אירוע קבוע בלו"ז או משימה קבועה, ביום מסוים בטיול (לפי id של היום)
const systemEventSchema = new mongoose.Schema({
  systemKey: { type: String, required: true },
  day: { type: String, required: true },
  time: time,
  title: { type: String, required: true },
  location: { type: String, default: '' },
  description: { type: String, default: '' },
}, { _id: false });

const systemTaskSchema = new mongoose.Schema({
  systemKey: { type: String, required: true },
  day: { type: String, required: true },
  title: { type: String, required: true },
  note: { type: String, default: '' },
}, { _id: false });

// מספרי חירום וטלפונים חשובים שמנהלי האתר מוסיפים לטיול (דף החירום והצ׳אט באתר).
// בהפלגה שלנו המספרים כתובים באתר עצמו, ושם השדה ריק
const emergencyLineSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true },
  number: { type: String, required: true, trim: true },
  whatsapp: { type: Boolean, default: false },
}, { _id: false });

const tripSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, trim: true, match: /^[a-z0-9-]+$/ },
  name: { type: String, required: true, trim: true },
  kind: { type: String, enum: ['cruise', 'flight', 'land'], default: 'cruise' },
  ship: { type: String, default: '', trim: true },
  // הטיול שהאתר מציג. כרגע יש אחד כזה, ובהמשך כל משתמש יבחר בין הטיולים שלו
  primary: { type: Boolean, default: false },
  days: { type: [daySchema], default: [] },
  systemEvents: { type: [systemEventSchema], default: [] },
  systemTasks: { type: [systemTaskSchema], default: [] },
  emergency: {
    lines: { type: [emergencyLineSchema], default: [] },
    note: { type: String, default: '', trim: true },
  },
  // חלקים של האתר שמנהל הטיול כיבה בטיול הזה (מפתחות מ-utils/tripSections.json). התפריט, הסרגל
  // התחתון וקיצורי הדרך באתר מסתירים אותם (tripFeatures.js באתר)
  off: { type: [String], default: [] },
  // מי יצר את הטיול ומי עדכן אותו אחרון (מסך ניהול הטיולים, routes/adminTrips.js)
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // קוד ההזמנה לטיול (routes/trips.js). מנהלי הטיול מעבירים אותו הלאה ויכולים להחליף אותו.
  // להפלגה הקוד הישן (INVITE_CODE ב-Render) ממשיך לעבוד גם בלי קוד כאן (utils/members.js)
  inviteCode: { type: String, trim: true, lowercase: true },
}, { timestamps: true });

tripSchema.index({ inviteCode: 1 }, { unique: true, partialFilterExpression: { inviteCode: { $type: 'string' } } });

module.exports = mongoose.models.Trip || mongoose.model('Trip', tripSchema);
