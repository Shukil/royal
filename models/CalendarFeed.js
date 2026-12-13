const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// קישור אישי לעדכון היומן בטלפון (routes/calendarFeed.js): לכל אדם בכל טיול קישור אחד.
// נשמר רק ה-hash של הקוד שבקישור, כך שמי שרואה את המסד לא יכול לבנות את הקישור.
// יצירת קישור חדש מחליפה את הקודם, ומחיקה מפסיקה אותו
const feedSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tokenHash: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now },
  lastUsedAt: { type: Date, default: null },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
feedSchema.index({ trip: 1, user: 1 }, { unique: true });
feedSchema.plugin(tripScope);

module.exports = mongoose.models.CalendarFeed || mongoose.model('CalendarFeed', feedSchema);
