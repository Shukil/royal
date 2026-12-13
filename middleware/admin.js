const { isAdminUser, isSiteAdmin, isTripAdmin } = require('../utils/families');

// אחרי middleware/auth.js (req.user הוא המשתמש עם הפרטים שלו בטיול של הבקשה):
// req.isAdmin - מנהל כלשהו בטיול (מנהל אתר, מנהל הטיול או מנהל משפחה),
// req.isTripAdmin - מנהל הטיול (או מנהל אתר), שמותרות לו פעולות על כל המשפחות והחברים של הטיול,
// req.isSiteAdmin - מנהל אתר (ADMIN_EMAILS), שרק לו מותר ליצור טיולים ולחבר את היומן ל-Drive
const loadAdmin = (req, res, next) => {
  const me = req.user;
  req.me = me;
  req.isAdmin = isAdminUser(me);
  req.isTripAdmin = isTripAdmin(me);
  req.isSiteAdmin = isSiteAdmin(me);
  next();
};

// פעולות של מנהלי אתר בלבד (יצירת טיולים, חיבור היומן ל-Drive, התזכורות לכולם)
const SITE_ADMIN_ONLY = { message: 'רק מנהלי האתר יכולים לעשות את זה' };
const requireSiteAdmin = (req, res, next) => {
  if (!req.isSiteAdmin) return res.status(403).json(SITE_ADMIN_ONLY);
  next();
};

// פעולות של מנהלי הטיול (הוספה ומחיקה של משפחות, העברה בין משפחות, מינוי מנהלים, קוד ההזמנה)
const TRIP_ADMIN_ONLY = { message: 'רק מנהלי הטיול יכולים לעשות את זה' };
const requireTripAdmin = (req, res, next) => {
  if (!req.isTripAdmin) return res.status(403).json(TRIP_ADMIN_ONLY);
  next();
};

// דפים של מנהלים בלבד. לאחרים עונים "לא נמצא", כדי לא לחשוף שהדף קיים
const requireAdmin = (req, res, next) => {
  if (!req.isAdmin) return res.status(404).json({ message: 'הדף לא נמצא' });
  next();
};

module.exports = { loadAdmin, requireAdmin, requireSiteAdmin, requireTripAdmin, SITE_ADMIN_ONLY, TRIP_ADMIN_ONLY };
