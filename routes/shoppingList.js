const express = require('express');
const { myMember, updateMember } = require('../utils/members');
const auth = require('../middleware/auth');
const { days: TRIP_DAYS } = require('../utils/tripSchedule.json');
const router = express.Router();

// רשימת מזכרות וקניות: רשימה אישית של מה לקנות, למי ובאיזה יום של הטיול.
// רק המשתמש עצמו רואה ועורך אותה. האתר שומר עותק בטלפון ושולח את הרשימה כולה כשיש חיבור
const MAX_ITEMS = 150;
const MAX_TEXT = 120;
const MAX_FOR = 60;
const DAY_IDS = new Set(TRIP_DAYS.filter((d) => !d.sea).map((d) => d.id));
const FIELD = 'shoppingList';

const toResponse = (user) => ({
  items: (user.shoppingList || []).map((i) => ({
    id: String(i._id), text: i.text, forWhom: i.forWhom || '', day: i.day || '', bought: Boolean(i.bought),
  })),
});
const respond = (res, user) => (user ? res.json(toResponse(user)) : res.status(401).json({ message: 'יש להתחבר' }));

router.use(auth);

router.get('/', async (req, res) => {
  respond(res, await myMember(req.userId, FIELD));
});

// שמירת הרשימה כולה (הוספה, עריכה, מחיקה וסימון נשלחים יחד)
router.put('/', async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ message: 'פורמט הרשימה אינו תקין' });
  if (items.length > MAX_ITEMS) return res.status(400).json({ message: `הרשימה יכולה להכיל עד ${MAX_ITEMS} פריטים` });

  const clean = [];
  for (const item of items) {
    const text = String(item?.text || '').trim();
    const forWhom = String(item?.forWhom || '').trim();
    const day = String(item?.day || '');
    if (!text) return res.status(400).json({ message: 'צריך לכתוב מה לקנות' });
    if (text.length > MAX_TEXT) return res.status(400).json({ message: `פריט יכול להכיל עד ${MAX_TEXT} תווים` });
    if (forWhom.length > MAX_FOR) return res.status(400).json({ message: `"למי" יכול להכיל עד ${MAX_FOR} תווים` });
    if (day && !DAY_IDS.has(day)) return res.status(400).json({ message: 'היום שנבחר לא קיים בטיול' });
    clean.push({ text, forWhom, day, bought: Boolean(item.bought) });
  }

  const user = await updateMember(req.userId, { $set: { [FIELD]: clean } }, FIELD);
  respond(res, user);
});

module.exports = router;
