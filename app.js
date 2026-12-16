const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

// האפליקציה עצמה, בלי התחברות למסד ובלי האזנה לפורט (server.js עושה את זה),
// כדי שהבדיקות (tests/) יוכלו לטעון אותה מול מסד זמני
const app = express();

// בלי "X-Powered-By: Express" (לא חושפים במה השרת בנוי), ועם כותרות אבטחה בסיסיות.
// השרת מחזיר רק JSON, אז אין סיבה שדפדפן יציג אותו בתוך מסגרת או יריץ ממנו תוכן
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });
  next();
});

// השרת ב-Render יושב מאחורי פרוקסי, ובלי זה כל הבקשות נראות כאילו הגיעו מאותה כתובת IP
// (וההגבלה על ניסיונות התחברות הייתה חוסמת את כולם יחד)
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));

// רק האתר שלנו יכול לקרוא לשרת מהדפדפן. הכתובות נלקחות מ-CORS_ORIGINS או מ-CLIENT_URL
// (מופרדות בפסיק), ובנוסף שרת הפיתוח המקומי. בלי אף אחד מהם השרת נשאר פתוח, עם אזהרה
const DEV_ORIGINS = ['http://localhost:5173', 'http://localhost:4173'];
const configuredOrigins = String(process.env.CORS_ORIGINS || process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
if (!configuredOrigins.length && process.env.NODE_ENV !== 'test') {
  console.warn('CORS_ORIGINS / CLIENT_URL is not set: the API accepts requests from any website');
}
const allowedOrigins = new Set([...configuredOrigins, ...DEV_ORIGINS]);
app.use(cors({
  origin: configuredOrigins.length ? (origin, done) => done(null, !origin || allowedOrigins.has(origin)) : true,
}));

app.use(express.json({ limit: '100kb' }));

// בדיקת חיים: לשירות שמעיר את השרת ב-Render (שנרדם אחרי רבע שעה בלי בקשות), ולדפדפן שמעיר אותו מראש
app.get('/api/health', (req, res) => {
  const db = mongoose.connection.readyState === 1;
  // commit: איזו גרסה של הקוד רצה בשרת (Render קובע את RENDER_GIT_COMMIT), כדי שאפשר יהיה לוודא שפריסה הושלמה
  const commit = (process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || undefined;
  res.status(db ? 200 : 503).json({ ok: db, db, commit });
});

// Routes
app.use('/api/auth', require('./routes/auth'));
// הטיול שהאתר מציג (הימים, התאריכים ושעות הנמל)
app.use('/api/trip', require('./routes/trip'));
app.use('/api/trips', require('./routes/trips'));
app.use('/api/cabin-tasks', require('./routes/cabinTasks'));
app.use('/api/personal-checklist', require('./routes/personalChecklist'));
app.use('/api/passport', require('./routes/passport'));
app.use('/api/birthdays', require('./routes/birthdays'));
app.use('/api/shopping-list', require('./routes/shoppingList'));
app.use('/api/events', require('./routes/events'));
app.use('/api/calendar-feed', require('./routes/calendarFeed'));
app.use('/api/ship-clock', require('./routes/shipClock'));
app.use('/api/port-day', require('./routes/portDay'));
app.use('/api/push', require('./routes/push'));
app.use('/api/plan', require('./routes/plan'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/travel', require('./routes/travel'));
app.use('/api/updates', require('./routes/updates'));
// דיווח על תקלות באתר, ורשימת התקלות למנהלים (תחת /api/admin, שלא נשמר בעותק ללא אינטרנט של האתר)
app.use('/api/client-errors', require('./routes/clientErrors').report);
app.use('/api/admin/errors', require('./routes/clientErrors').admin);
// "מי מוכן לטיול": כל משתמש מדווח על עצמו, ומנהלים רואים את הרשימה (תחת /api/admin, שלא נשמר בעותק ללא אינטרנט)
app.use('/api/readiness', require('./routes/readiness').report);
app.use('/api/admin/readiness', require('./routes/readiness').admin);
// ניהול הטיולים (יצירה ועריכה של טיול). רק למנהלי האתר
app.use('/api/admin/trips', require('./routes/adminTrips'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/polls', require('./routes/polls'));
app.use('/api/helper', require('./routes/helper'));
// יומן זיכרונות: תמונות ב-Google Drive ושורה לכל יום
app.use('/api/journal', require('./routes/journal'));
app.use('/api/whats-new', require('./routes/whatsNew'));

// שגיאות מכל הנתיבים
app.use(require('./middleware/errors'));

module.exports = app;
