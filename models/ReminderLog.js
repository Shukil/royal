const mongoose = require('mongoose');

// תזכורות אוטומטיות שכבר נשלחו (utils/eventReminders.js), כדי שלא יישלחו פעמיים,
// גם אם השרת עלה מחדש באמצע. key ייחודי, למשל "event:<id>:2027-08-17T19:30" או "morning:2027-08-17".
// נמחקות לבד אחרי 60 יום
const reminderLogSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 24 * 60 * 60 },
});

module.exports = mongoose.models.ReminderLog || mongoose.model('ReminderLog', reminderLogSchema);
