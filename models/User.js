const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  // מי שנרשם עם גוגל ועוד לא יצר סיסמה: אין סיסמה (אפשר ליצור דרך "שכחתי סיסמה")
  password: { type: String, required() { return !this.googleId; } },
  // מזהה חשבון הגוגל (sub מה-ID token), אחרי הרשמה או התחברות עם גוגל (routes/auth.js)
  googleId: { type: String, default: undefined, index: { unique: true, sparse: true } },
  cabinNumber: { type: String, default: 'לא שויך' },
  // המפתח של המשפחה (models/Family.js), או null. נקבע בהרשמה ומשתנה בדף ניהול המשפחות.
  // אצל משתמשים מלפני שהשדה נוסף הוא חסר, ו-utils/families.js ממלא אותו פעם אחת
  family: { type: String, default: undefined },
  // מנהל משפחה: רואה את כל דפי המנהלים (בנוסף למנהלי האתר שב-ADMIN_EMAILS)
  isAdmin: { type: Boolean, default: false },

  // צ'ק ליסט אישי. כל עוד המשתמש לא ערך אותו, השדה ריק ומוצגת רשימת ברירת המחדל
  personalChecklist: {
    type: [{ text: { type: String, required: true }, done: { type: Boolean, default: false } }],
    default: undefined,
  },

  // רשימת מזכרות וקניות אישית: מה לקנות, למי, ובאיזה יום של הטיול (ריק = בכל מקום)
  shoppingList: {
    type: [{
      text: { type: String, required: true },
      forWhom: { type: String, default: '' },
      day: { type: String, default: '' },
      bought: { type: Boolean, default: false },
    }],
    default: undefined,
  },

  // אילו התראות אוטומטיות לשלוח (utils/eventReminders.js). שדה חסר = מופעל
  pushPrefs: {
    type: {
      _id: false,
      reminders: Boolean,
      morning: Boolean,
      back: Boolean, // תזכורת לחזור לספינה בימי נמל
    },
    default: undefined,
  },

  // שחזור סיסמה
  resetTokenHash: String,
  resetTokenExpires: Date,

  // אימות המייל: מי שנרשם מקבל קישור במייל (routes/auth.js). false = עוד לא אישר את הקישור.
  // אצל משתמשים מלפני שהשדה נוסף הוא חסר, והם נחשבים מאומתים. מנהל אתר (ADMIN_EMAILS) מקבל
  // את ההרשאות רק אחרי האימות, כדי שמי שנרשם עם המייל של מנהל לא יקבל אותן (utils/members.js)
  emailVerified: { type: Boolean, default: undefined },
  verifyTokenHash: String,
  verifyTokenExpires: Date,

  // מה האתר דיווח על ההכנות לטיול (routes/readiness.js), לדף "מי מוכן לטיול" של המנהלים:
  // האם האתר מותקן כאפליקציה, מתי לחצו "להתכונן להפלגה" ומה נשמר, האם בחרו "השאר אותי מחובר",
  // ומתי האתר נפתח לאחרונה עם חיבור. התראות נספרות מההרשמות להתראות (PushSubscription)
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

  // החודש שבו הדרכון פג (YYYY-MM), לבדיקה שהוא בתוקף 6 חודשים אחרי הטיול (routes/passport.js).
  // רק חודש ושנה: מספר הדרכון לא נשמר
  passportExpiry: { type: String, default: undefined },

  // יום ההולדת: רק יום וחודש (MM-DD), בלי שנה. מי שבטיול רואה אותו רק אם הוא יוצא בימי הטיול (routes/birthdays.js)
  birthday: { type: String, default: undefined },

  // עולה בכל החלפת סיסמה, וכך מנתק את כל המכשירים האחרים (middleware/auth.js)
  tokenVersion: { type: Number, default: 0 },

  createdAt: { type: Date, default: Date.now }
});

userSchema.virtual('name').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
