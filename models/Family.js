const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// משפחה בטיול. key הוא מזהה קבוע (נקבע בטעינת נתוני הטיול, או אקראי למשפחה שנוספה מדף הניהול),
// והוא מה שנשמר אצל המשתמשים ובאירועים המשפחתיים. את השם (label) אפשר לשנות.
// lastNames: שמות משפחה (כולל כתיב אחר) שמשייכים נרשם חדש למשפחה הזו, אם אין לו קרוב רשום
// insuranceLine ו-phones: פרטים שמנהל המשפחה ממלא בדף "פרטים לצ׳אט", והצ׳אט מציג רק לבני אותה משפחה
// (מוקד ביטוח הנסיעות של המשפחה, וטלפונים של בני המשפחה). מספר הפוליסה לא נשמר
const familySchema = new mongoose.Schema({
  key: { type: String, required: true, trim: true },
  label: { type: String, required: true, trim: true },
  lastNames: [{ type: String, trim: true }],
  insuranceLine: { type: String, default: '', trim: true },
  phones: [{ _id: false, name: { type: String, trim: true }, number: { type: String, trim: true } }],
  // קוד הזמנה של המשפחה (routes/admin.js): מי שנרשם או מצטרף איתו נכנס ישר למשפחה הזו, בלי ניחוש לפי שם המשפחה.
  // ייחודי בכל האתר, כי מהקוד לבד מוצאים את הטיול ואת המשפחה (utils/members.js)
  inviteCode: { type: String, trim: true, lowercase: true },
  createdAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
// ייחודי בתוך כל טיול (האינדקס הישן, בלי הטיול, נמחק בסקריפט המעבר scripts/migrate-members.js)
familySchema.index({ trip: 1, key: 1 }, { unique: true });
familySchema.index({ inviteCode: 1 }, { unique: true, partialFilterExpression: { inviteCode: { $type: 'string' } } });
familySchema.plugin(tripScope);

module.exports = mongoose.models.Family || mongoose.model('Family', familySchema);
