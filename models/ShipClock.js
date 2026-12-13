const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// שעון הספינה ביום מסוים בהפלגה, ביחס לשעה המקומית בנמל.
// משותף לכל המשפחות: מי שרואה בתוכנייה היומית שהספינה בשעה אחרת מעדכן, וכולם רואים
const shipClockSchema = new mongoose.Schema({
  date: { type: String, required: true }, // "2027-08-17"
  shift: { type: Number, required: true, min: -2, max: 2 }, // שעות מול השעה המקומית: 1 = הספינה שעה קדימה
  updatedBy: { type: String, default: '' },
  updatedAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
// ייחודי בתוך כל טיול (האינדקס הישן, בלי הטיול, נמחק בסקריפט המעבר scripts/migrate-members.js)
shipClockSchema.index({ trip: 1, date: 1 }, { unique: true });
shipClockSchema.plugin(tripScope);

module.exports = mongoose.models.ShipClock || mongoose.model('ShipClock', shipClockSchema);
