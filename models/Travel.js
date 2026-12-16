const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const { ObjectId } = mongoose.Schema.Types;

// טיסה או לינה של משפחה בטיול (routes/travel.js, הדף "טיסות ולינה" באתר).
// kind: flight = טיסה (מאיפה, לאן, תאריך, שעת המראה ונחיתה), stay = לינה (מלון או דירה, כתובת, כניסה ויציאה).
// family: המשפחה בטיול. מי שעוד לא שויך למשפחה שומר לעצמו (family ריק, createdBy הוא).
// התאריכים והשעות כטקסט בשעון המקומי של המקום, כמו בלו״ז
const travelSchema = new mongoose.Schema({
  kind: { type: String, enum: ['flight', 'stay'], required: true },
  family: { type: String, default: null },
  title: { type: String, required: true, trim: true },
  from: { type: String, default: '', trim: true },
  to: { type: String, default: '', trim: true },
  address: { type: String, default: '', trim: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  time: { type: String, default: '', match: /^(\d{2}:\d{2})?$/ },
  endDate: { type: String, default: '', match: /^(\d{4}-\d{2}-\d{2})?$/ },
  endTime: { type: String, default: '', match: /^(\d{2}:\d{2})?$/ },
  confirmation: { type: String, default: '', trim: true },
  note: { type: String, default: '', trim: true },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now },
});

travelSchema.index({ date: 1, time: 1 });

// שייך לטיול (שדה trip, utils/tripScope.js)
travelSchema.plugin(tripScope);

module.exports = mongoose.models.Travel || mongoose.model('Travel', travelSchema);
