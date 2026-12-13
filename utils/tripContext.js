const { AsyncLocalStorage } = require('node:async_hooks');

// הטיול של הבקשה הנוכחית (או של עבודת רקע שרצה לטיול מסוים), בלי להעביר אותו בכל פונקציה.
// middleware/auth.js קובע אותו לכל בקשה מחוברת, utils/tripJobs.js לכל טיול בעבודות הרקע.
// בתוך הקשר כזה כל שאילתה על נתוני טיול מסוננת לטיול הזה בלבד (utils/tripScope.js), והטיול
// הנוכחי (utils/currentTrip.js) הוא הטיול הזה. מחוץ להקשר (הפעלת השרת, סקריפטים) אין סינון.
//
// store: { trip } - הטיול (אובייקט מ-currentTrip), או null למשתמש שאין לו אף טיול
const storage = new AsyncLocalStorage();

const runInTrip = (trip, fn) => storage.run({ trip: trip || null }, fn);
const tripStore = () => storage.getStore();

// middleware שקורא את גוף הבקשה (למשל express.raw) ממשיך מאירועים של הזרם, ושם ההקשר של הטיול יכול ללכת לאיבוד.
// העטיפה מחזירה את ההקשר לפני שהבקשה ממשיכה
const keepTrip = (middleware) => (req, res, next) => {
  const store = storage.getStore();
  middleware(req, res, (err) => (store ? storage.run(store, () => next(err)) : next(err)));
};

module.exports = { runInTrip, tripStore, keepTrip };
