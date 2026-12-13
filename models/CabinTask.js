const mongoose = require('mongoose');
const { tripScope } = require('../utils/tripScope');

const cabinTaskSchema = new mongoose.Schema({
  cabinNumber: { type: String, required: true },
  text: { type: String, required: true },
  createdBy: { type: String, required: true }, // מי הוסיף את המשימה
  assignedTo: { type: String, default: '' },   // באחריות מי (אופציונלי)
  isCompleted: { type: Boolean, default: false },
  completedBy: { type: String, default: '' },  // מי סימן וי
  createdAt: { type: Date, default: Date.now },
  // מזהה שהטלפון נותן למשימה שנוספה בלי חיבור (cruise-frontend/src/outbox.js).
  // אם השליחה חוזרת אחרי ניתוק, השרת מזהה שהמשימה כבר נוצרה ולא יוצר אותה פעמיים
  clientId: { type: String }
});

cabinTaskSchema.index({ cabinNumber: 1, createdAt: -1 });

// שייך לטיול (שדה trip, utils/tripScope.js)
cabinTaskSchema.plugin(tripScope);

module.exports = mongoose.models.CabinTask || mongoose.model('CabinTask', cabinTaskSchema);