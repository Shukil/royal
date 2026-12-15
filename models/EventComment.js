const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const { ObjectId } = mongoose.Schema.Types;

// תגובה לאירוע. parent ריק = תגובה ראשית, אחרת זו תגובה לתגובה (בכל עומק)
const eventCommentSchema = new mongoose.Schema({
  event: { type: ObjectId, ref: 'Event', required: true, index: true },
  author: { type: ObjectId, ref: 'User', required: true },
  parent: { type: ObjectId, ref: 'EventComment', default: null },
  text: { type: String, required: true, trim: true },
  // תגובה שנמחקה אבל יש לה תגובות: נשארת במקומה בלי טקסט ("התגובה נמחקה"), כדי שהתשובות אליה לא ייעלמו
  deletedAt: { type: Date, default: undefined },
  createdAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
eventCommentSchema.plugin(tripScope);

module.exports = mongoose.models.EventComment || mongoose.model('EventComment', eventCommentSchema);
