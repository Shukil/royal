require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');

// משתנה חסר בסביבה (למשל ב-Render) — מדפיסים רק את שמות המשתנים הדומים, בלי ערכים
if (!process.env.MONGO_URI) {
  const similar = Object.keys(process.env).filter((k) => /MONGO|JWT|URI|SMTP|CLIENT/i.test(k));
  console.error('MONGO_URI is not set. Similar env var names found:', similar);
}

// מפתח קצר לחתימת טוקני ההתחברות קל יותר לניחוש. מדפיסים רק את האורך, לא את המפתח
if ((process.env.JWT_SECRET || '').length < 32) {
  console.warn(`JWT_SECRET is too short (${(process.env.JWT_SECRET || '').length} characters). Use a random value of at least 32 characters.`);
}

// התחברות למסד הנתונים
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('Connected to MongoDB');
    // הטיול הראשי מהמסד (במסד חדש הוא נוצר קודם מ-utils/tripSchedule.json), ורענון מדי פעם
    const currentTrip = require('./utils/currentTrip');
    await require('./utils/primaryTrip').ensurePrimaryTrip()
      .then(() => currentTrip.load())
      .catch((err) => console.error('Loading the trip failed, trying again in a few minutes', err.message));
    currentTrip.startRefresh();
    // המשפחות במסד (נטענות עם scripts/seed-trip-data.js), ושיוך משתמשים ותיקים למשפחה
    await require('./utils/families').setupFamilies();
    // האירועים והמשימות הקבועים של כל טיול (utils/tripJobs.js). הטיסות של המשפחות כבר שמורות במסד
    const { forEachTrip } = require('./utils/tripJobs');
    await forEachTrip(async () => {
      await require('./routes/events').seedSystemEvents();
      await require('./routes/tasks').seedSystemTasks();
    });
    // תזכורות למשימות שמגיע תאריך היעד שלהן
    require('./utils/taskReminders').startTaskReminders();
    // תזכורת חצי שעה לפני אירוע שאישרו אליו הגעה, וסיכום בוקר בימי נמל
    require('./utils/eventReminders').startEventReminders();
    // מנויי התראות עם כתובת לא מורשית (נשמרו לפני שנוספה הבדיקה) נמחקים
    await require('./utils/push').purgeInvalidSubscriptions();
  })
  .catch((err) => console.log('Failed to connect to MongoDB', err));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
