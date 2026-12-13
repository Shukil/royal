const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// פרטים כלליים לטיול שמנהלים ממלאים, והצ׳אט של "שאלות מהירות" משתמש בהם כשהם קיימים.
// מסמך אחד בלבד (key: 'trip'). הפרטים נשמרים רק במסד, כי המאגר ציבורי.
// shipEmergency: מספר החירום של הספינה מהטלפון בחדר
// portAgents: { [id של יום נמל ב-tripSchedule.json]: מספר סוכן הנמל }
// תחנת ההתכנסות נשמרת לכל חדר (models/Cabin.js), וביטוח הנסיעות והטלפונים לכל משפחה (models/Family.js)
const helperInfoSchema = new mongoose.Schema({
  key: { type: String, required: true, default: 'trip' },
  shipEmergency: { type: String, default: '', trim: true },
  portAgents: { type: Map, of: String, default: {} },
  updatedAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
// ייחודי בתוך כל טיול (האינדקס הישן, בלי הטיול, נמחק בסקריפט המעבר scripts/migrate-members.js)
helperInfoSchema.index({ trip: 1, key: 1 }, { unique: true });
helperInfoSchema.plugin(tripScope);

module.exports = mongoose.models.HelperInfo || mongoose.model('HelperInfo', helperInfoSchema);
