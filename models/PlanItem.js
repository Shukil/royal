const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// פריט בתוכנית של יום בטיול (משותף לכל המשפחות): מה עושים, מתי, מי מצטרף ומה כבר הוזמן
const planItemSchema = new mongoose.Schema({
  date: { type: String, required: true, index: true }, // "2027-08-21"
  start: { type: String, required: true }, // "HH:MM"
  end: { type: String, default: '' }, // "HH:MM" או ריק
  title: { type: String, required: true },
  who: { type: String, default: '' }, // מי מצטרף, בטקסט חופשי ("כולם", "המשפחה שלנו")
  // מי לחץ "אני מצטרף" (או צורף עם המשפחה). השמות נקראים מהמשתמשים בכל טעינה
  joiners: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  booked: { type: Boolean, default: false }, // כבר הוזמן / יש כרטיסים
  note: { type: String, default: '' },
  link: { type: String, default: '' }, // קישור להזמנה או לאתר
  createdBy: { type: String, default: '' },
  updatedBy: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
planItemSchema.plugin(tripScope);

module.exports = mongoose.models.PlanItem || mongoose.model('PlanItem', planItemSchema);
