const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// שאלה שהצ׳אט של "שאלות מהירות" לא מצא לה תשובה. נשמר רק הטקסט, בלי מי שאל (בלי משתמש, חדר או משפחה),
// כדי לראות בדף הניהול מה שואלים ולשפר את הצ׳אט. key הוא הטקסט בצורה אחידה, כדי לקבץ שאלות זהות.
// כל שאלה נמחקת לבד אחרי KEEP_DAYS ימים (אינדקס TTL של MongoDB)
const KEEP_DAYS = 60;

const unansweredQuestionSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true, maxlength: 200 },
  key: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: KEEP_DAYS * 24 * 60 * 60 },
});

unansweredQuestionSchema.index({ key: 1 });

// שייך לטיול (שדה trip, utils/tripScope.js)
unansweredQuestionSchema.plugin(tripScope);

const UnansweredQuestion = mongoose.models.UnansweredQuestion
  || mongoose.model('UnansweredQuestion', unansweredQuestionSchema);

module.exports = UnansweredQuestion;
module.exports.KEEP_DAYS = KEEP_DAYS;
