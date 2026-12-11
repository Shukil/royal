const mongoose = require('mongoose');

// חדר של הקבוצה בספינה. type הוא סוג החדר (interior, balcony...), והאתר מציג לפיו את הפרטים
// (cruise-frontend/src/cabins.js). firstNames: שמות פרטיים שמשובצים לחדר הזה כניחוש ראשוני בהרשמה.
// הנתונים נשמרים רק במסד (המאגר ציבורי) ונטענים אליו עם scripts/seed-trip-data.js
const cabinSchema = new mongoose.Schema({
  number: { type: String, required: true, unique: true, trim: true, match: /^\d{3,6}$/ },
  type: { type: String, default: '', trim: true },
  firstNames: [{ type: String, trim: true }],
});

module.exports = mongoose.models.Cabin || mongoose.model('Cabin', cabinSchema);
