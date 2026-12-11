const mongoose = require('mongoose');

// משפחה בטיול. key הוא מזהה קבוע (נקבע בטעינת נתוני הטיול, או אקראי למשפחה שנוספה מדף הניהול),
// והוא מה שנשמר אצל המשתמשים ובאירועים המשפחתיים. את השם (label) אפשר לשנות.
// lastNames: שמות משפחה (כולל כתיב אחר) שמשייכים נרשם חדש למשפחה הזו, אם אין לו קרוב רשום
const familySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true },
  label: { type: String, required: true, trim: true },
  lastNames: [{ type: String, trim: true }],
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.Family || mongoose.model('Family', familySchema);
