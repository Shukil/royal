const express = require('express');
const auth = require('../middleware/auth');
const currentTrip = require('../utils/currentTrip');
const router = express.Router();

// הטיול שהאתר מציג: השם, סוג הטיול והימים (תאריכים, אזורי זמן, שעות הנמל ומה שמוצג בכל יום).
// האתר שומר את התשובה במכשיר ומשתמש בה בפתיחה הבאה, וכשאין תשובה הוא משתמש בעותק שנבנה איתו.
// version משתנה בכל עדכון של הטיול, כדי שהאתר ידע אם העותק שלו ישן
router.get('/', auth, (req, res) => {
  const trip = currentTrip.get();
  res.json({
    trip: {
      id: trip._id,
      slug: trip.slug,
      name: trip.name,
      kind: trip.kind,
      ship: trip.ship,
      days: trip.days,
      version: trip.updatedAt || 'file',
    },
  });
});

module.exports = router;
