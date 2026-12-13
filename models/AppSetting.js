const mongoose = require('mongoose');

// הגדרות של השרת שנשמרות במסד, מפתח וערך. כרגע: החיבור ל-Google Drive של יומן הזיכרונות
// (utils/drive.js), שהטוקן שלו נשמר מוצפן, ומזהי התיקיות ב-Drive
const appSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.AppSetting || mongoose.model('AppSetting', appSettingSchema);
