const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const { ObjectId } = mongoose.Schema.Types;

// תמונה ביומן הזיכרונות. הקובץ עצמו נשמר ב-Google Drive (driveId בגודל מלא, thumbId בקטן),
// וכאן רק מה שהאתר צריך: היום, מי העלה, כיתוב, ומי מופיע בתמונה (תיוג בשמות)
const journalPhotoSchema = new mongoose.Schema({
  date: { type: String, required: true },
  user: { type: ObjectId, ref: 'User', required: true },
  driveId: { type: String, required: true },
  thumbId: { type: String, required: true },
  caption: { type: String, default: '', trim: true },
  tags: [{ type: ObjectId, ref: 'User' }],
  // "תמונת היום": מי בחר בתמונה הזו. כל אחד בוחר תמונה אחת לכל יום (routes/journal.js)
  votes: { type: [{ type: ObjectId, ref: 'User' }], default: undefined },
  createdAt: { type: Date, default: Date.now },
});

journalPhotoSchema.index({ date: 1, createdAt: 1 });
journalPhotoSchema.index({ tags: 1 });

// שייך לטיול (שדה trip, utils/tripScope.js)
journalPhotoSchema.plugin(tripScope);

module.exports = mongoose.models.JournalPhoto || mongoose.model('JournalPhoto', journalPhotoSchema);
