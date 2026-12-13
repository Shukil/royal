const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

// משימה משותפת עם תאריך יעד ואחראי (לפני הטיול ובימי הטיול)
const taskSchema = new mongoose.Schema({
  title: { type: String, required: true },
  due: { type: String, required: true, index: true }, // "YYYY-MM-DD"
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = כולם
  note: { type: String, default: '' },
  done: { type: Boolean, default: false },
  doneBy: { type: String, default: '' },
  doneAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = משימה קבועה של הטיול
  createdByName: { type: String, default: '' },
  systemKey: { type: String },
  remindedAt: { type: Date, default: null }, // מתי נשלחה תזכורת (כדי לא לשלוח פעמיים)
  createdAt: { type: Date, default: Date.now },
});

// שייך לטיול (שדה trip, utils/tripScope.js)
// ייחודי בתוך כל טיול (האינדקס הישן, בלי הטיול, נמחק בסקריפט המעבר scripts/migrate-members.js)
taskSchema.index({ trip: 1, systemKey: 1 }, { unique: true, partialFilterExpression: { systemKey: { $type: 'string' } } });
taskSchema.plugin(tripScope);

module.exports = mongoose.models.Task || mongoose.model('Task', taskSchema);
