const cors = require('cors');

// רק האתר שלנו יכול לקרוא לשרת מהדפדפן. הכתובות נלקחות מ-CORS_ORIGINS או מ-CLIENT_URL
// (מופרדות בפסיק), ובנוסף שרת הפיתוח המקומי. בלי אף אחד מהם השרת סגור לכל אתר חוץ משרת הפיתוח,
// עם שגיאה בלוג, כדי שהגדרה חסרה ב-Render לא תפתח את השרת לכל אתר בשקט.
// בקשות בלי Origin (אפליקציית יומן שמושכת את הקישור, בדיקת חיים) לא באות מאתר, ועוברות
const DEV_ORIGINS = ['http://localhost:5173', 'http://localhost:4173'];

const configuredOrigins = (env = process.env) => String(env.CORS_ORIGINS || env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// הפונקציה ש-cors מקבל ב-origin: true לאתר מותר
const corsOrigin = (env = process.env) => {
  const configured = configuredOrigins(env);
  if (!configured.length && env.NODE_ENV !== 'test') {
    console.error('CORS_ORIGINS / CLIENT_URL is not set: the API only accepts browser requests from the local dev server');
  }
  const allowed = new Set([...configured, ...DEV_ORIGINS]);
  return (origin, done) => done(null, !origin || allowed.has(origin));
};

const corsMiddleware = (env = process.env) => cors({ origin: corsOrigin(env) });

module.exports = { corsMiddleware, corsOrigin, configuredOrigins, DEV_ORIGINS };
