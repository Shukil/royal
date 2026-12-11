const mongoose = require('mongoose');

// תקלה שקרתה באתר אצל אחד מבני המשפחה (מסך השגיאה הופיע, או שגיאה בקוד של הדף).
// האתר שולח רק את סוג התקלה, ההודעה הטכנית, הדף (בלי פרמטרים), הגרסה וסוג המכשיר,
// בלי שם, מייל, חדר או משפחה. key מקבץ תקלות זהות. כל דיווח נמחק לבד אחרי KEEP_DAYS ימים
const KEEP_DAYS = 30;
const KINDS = ['screen', 'chunk', 'script'];

const clientErrorSchema = new mongoose.Schema({
  kind: { type: String, enum: KINDS, required: true },
  message: { type: String, required: true, maxlength: 300 },
  page: { type: String, default: '', maxlength: 100 },
  version: { type: String, default: '', maxlength: 20 },
  device: { type: String, default: '', maxlength: 40 },
  offline: { type: Boolean, default: false },
  key: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: KEEP_DAYS * 24 * 60 * 60 },
});

clientErrorSchema.index({ key: 1 });

const ClientError = mongoose.models.ClientError || mongoose.model('ClientError', clientErrorSchema);

module.exports = ClientError;
module.exports.KEEP_DAYS = KEEP_DAYS;
module.exports.KINDS = KINDS;
