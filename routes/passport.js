const express = require('express');
const User = require('../models/User');
const auth = require('../middleware/auth');
const currentTrip = require('../utils/currentTrip');
const { validMonth, needsPassport, neededMonth, passportStatus } = require('../utils/passport');

// תוקף הדרכון של המשתמש המחובר: רק חודש ושנה (YYYY-MM), בלי מספר דרכון.
// הדרכון שייך לאדם ולא לטיול, ולכן נשמר אצל המשתמש. הבדיקה היא מול הטיול הנוכחי (utils/passport.js)
const router = express.Router();
router.use(auth);

const answer = (expiry) => {
  const trip = currentTrip.get();
  return {
    expiry: expiry || null,
    needed: needsPassport(trip),
    neededMonth: neededMonth(trip),
    status: passportStatus(expiry, trip),
  };
};

router.get('/', async (req, res) => {
  const me = await User.findById(req.userId).select('passportExpiry').lean();
  res.json(answer(me?.passportExpiry));
});

router.put('/', async (req, res) => {
  const expiry = req.body?.expiry;
  if (expiry === null || expiry === '') {
    await User.updateOne({ _id: req.userId }, { $unset: { passportExpiry: 1 } });
    return res.json(answer(null));
  }
  if (!validMonth(expiry)) return res.status(400).json({ message: 'צריך חודש ושנה בלבד, למשל 2029-03' });
  await User.updateOne({ _id: req.userId }, { $set: { passportExpiry: expiry } });
  res.json(answer(expiry));
});

module.exports = router;
