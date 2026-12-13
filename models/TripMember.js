const mongoose = require('mongoose');

// מי בכל טיול. אדם אחד (User) יכול להיות בכמה טיולים, ולכל טיול יש לו פרטים משלו:
// המשפחה, החדר, האם הוא מנהל משפחה, הצ'ק ליסט האישי, רשימת הקניות וההכנות לטיול.
// role: admin הוא מנהל הטיול (מזמין אנשים ומנהל את המשפחות והחברים של הטיול הזה בלבד).
// מנהלי האתר (ADMIN_EMAILS) הם מנהלים בכל טיול שהם חברים בו.
// מי שהוסר מהטיול נשאר כאן עם removedAt, ולא רואה את הטיול (utils/members.js).
//
// לפני סקריפט המעבר (scripts/migrate-members.js) אין כאן אף רשומה: מי שאין לו אף רשומה נחשב חבר
// בטיול הראשי (ההפלגה) עם הפרטים ששמורים אצלו ב-User, כך שאף אחד לא מאבד גישה עד שהמעבר רץ
const memberSchema = new mongoose.Schema({
  trip: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['member', 'admin'], default: 'member' },
  // המפתח של המשפחה בטיול הזה (models/Family.js), או null
  family: { type: String, default: null },
  cabinNumber: { type: String, default: 'לא שויך' },
  // מנהל משפחה בטיול הזה
  isAdmin: { type: Boolean, default: false },
  personalChecklist: {
    type: [{ text: { type: String, required: true }, done: { type: Boolean, default: false } }],
    default: undefined,
  },
  shoppingList: {
    type: [{
      text: { type: String, required: true },
      forWhom: { type: String, default: '' },
      day: { type: String, default: '' },
      bought: { type: Boolean, default: false },
    }],
    default: undefined,
  },
  readiness: {
    type: {
      _id: false,
      installed: Boolean,
      prepAt: Date,
      prepResult: { type: String, enum: ['full', 'mostly', 'partial'] },
      longLogin: Boolean,
      seenAt: Date,
    },
    default: undefined,
  },
  joinedAt: { type: Date, default: Date.now },
  removedAt: { type: Date, default: null },
});

memberSchema.index({ trip: 1, user: 1 }, { unique: true });
memberSchema.index({ user: 1 });

module.exports = mongoose.models.TripMember || mongoose.model('TripMember', memberSchema);
