const Cabin = require('../models/Cabin');

// החדרים נשמרים במסד (models/Cabin.js), לא בקוד, כי המאגר ציבורי.
// החדר של נרשם חדש הוא ניחוש ראשוני לפי השם הפרטי. אחרי ההרשמה החדר נשמר אצל המשתמש במסד
// ומשתנה רק מדף ניהול המשפחות (routes/admin.js)
const UNASSIGNED = 'לא שויך';

const cabinFor = async (firstName) => {
  const name = String(firstName || '').trim();
  if (!name) return UNASSIGNED;
  const cabin = await Cabin.findOne({ firstNames: name }).select('number').lean();
  return cabin?.number || UNASSIGNED;
};

// { מספר חדר: סוג החדר }, כדי שהאתר יציג את פרטי החדר
const cabinTypes = async () => {
  const cabins = await Cabin.find({ type: { $ne: '' } }).select('number type').lean();
  return Object.fromEntries(cabins.map((c) => [c.number, c.type]));
};

module.exports = { cabinFor, cabinTypes, UNASSIGNED };
