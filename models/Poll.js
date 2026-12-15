const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const { ObjectId } = mongoose.Schema.Types;

// סקר מהיר: שאלה עם כמה תשובות. כל אחד בוחר תשובה אחת, או כמה תשובות כשהסקר פתוח לבחירה מרובה (multi).
// כל עוד הסקר פתוח, כל מי שרואה אותו יכול להוסיף תשובה.
// audience: 'all' לכל המשתתפים, או 'family' רק למשפחה של מי שיצר אותו (family)
const pollSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true },
  options: [{ type: String, required: true, trim: true }],
  audience: { type: String, enum: ['all', 'family'], required: true },
  family: { type: String, default: null },
  multi: { type: Boolean, default: false },
  createdBy: { type: ObjectId, ref: 'User', required: true },
  votes: [{
    _id: false,
    user: { type: ObjectId, ref: 'User', required: true },
    option: { type: Number, required: true },
    at: { type: Date, default: Date.now },
  }],
  closedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

pollSchema.index({ createdAt: -1 });

// שייך לטיול (שדה trip, utils/tripScope.js)
pollSchema.plugin(tripScope);

module.exports = mongoose.models.Poll || mongoose.model('Poll', pollSchema);
