const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const { ObjectId } = mongoose.Schema.Types;

// "השורה של היום" ביומן הזיכרונות: משפט אחד של כל משתתף על כל יום
const journalNoteSchema = new mongoose.Schema({
  date: { type: String, required: true },
  user: { type: ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true },
  updatedAt: { type: Date, default: Date.now },
});

// שורה אחת לכל אדם בכל יום, בתוך כל טיול (האינדקס הישן, בלי הטיול, נמחק במעבר של 13.12.2026)
journalNoteSchema.index({ trip: 1, date: 1, user: 1 }, { unique: true });

// שייך לטיול (שדה trip, utils/tripScope.js)
journalNoteSchema.plugin(tripScope);

module.exports = mongoose.models.JournalNote || mongoose.model('JournalNote', journalNoteSchema);
