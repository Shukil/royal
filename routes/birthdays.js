const express = require('express');
const User = require('../models/User');
const auth = require('../middleware/auth');
const currentTrip = require('../utils/currentTrip');
const { tripUsers } = require('../utils/members');
const { validBirthday, birthdaysInTrip } = require('../utils/birthday');

// ימי הולדת בטיול. כל אחד שומר בפרופיל רק יום וחודש (בלי שנה), ומי שבטיול רואה רק
// את ימי ההולדת שיוצאים בימי הטיול, כדי לחגוג יחד (utils/birthday.js)
const router = express.Router();
router.use(auth);

// ימי ההולדת בטיול הנוכחי: [{ date, name, firstName }]
router.get('/', async (req, res) => {
  const users = await tripUsers({ birthday: { $exists: true } }, { select: 'firstName lastName birthday' });
  res.json({ birthdays: birthdaysInTrip(users, currentTrip.get()) });
});

router.get('/me', async (req, res) => {
  const me = await User.findById(req.userId).select('birthday').lean();
  res.json({ birthday: me?.birthday || null });
});

router.put('/me', async (req, res) => {
  const birthday = req.body?.birthday;
  if (birthday === null || birthday === '') {
    await User.updateOne({ _id: req.userId }, { $unset: { birthday: 1 } });
    return res.json({ birthday: null });
  }
  if (!validBirthday(birthday)) return res.status(400).json({ message: 'צריך יום וחודש בלבד, למשל 08-17' });
  await User.updateOne({ _id: req.userId }, { $set: { birthday } });
  res.json({ birthday });
});

module.exports = router;
