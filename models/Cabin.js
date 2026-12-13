const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// חדר של הקבוצה בספינה. type הוא סוג החדר (interior, balcony...), והאתר מציג לפיו את הפרטים
// (cruise-frontend/src/cabins.js). firstNames: שמות פרטיים שמשובצים לחדר הזה כניחוש ראשוני בהרשמה.
// musterStation: תחנת ההתכנסות של החדר (לתרגיל הבטיחות ולחירום), ממלאים אותה בדף "פרטים לצ׳אט".
// הנתונים נשמרים רק במסד (המאגר ציבורי) ונטענים אליו עם scripts/seed-trip-data.js
const cabinSchema = new mongoose.Schema({
  number: { type: String, required: true, trim: true, match: /^\d{3,6}$/ },
  type: { type: String, default: '', trim: true },
  firstNames: [{ type: String, trim: true }],
  musterStation: { type: String, default: '', trim: true },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
// ייחודי בתוך כל טיול (האינדקס הישן, בלי הטיול, נמחק בסקריפט המעבר scripts/migrate-members.js)
cabinSchema.index({ trip: 1, number: 1 }, { unique: true });
cabinSchema.plugin(tripScope);

module.exports = mongoose.models.Cabin || mongoose.model('Cabin', cabinSchema);
