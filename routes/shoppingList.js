const express = require('express');
const mongoose = require('mongoose');
const FamilyShoppingItem = require('../models/FamilyShoppingItem');
const User = require('../models/User');
const currentTrip = require('../utils/currentTrip');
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

// ===== הרשימה המשותפת של המשפחה =====
// כל בני המשפחה בטיול רואים אותה, מוסיפים, מסמנים "נקנה" ומוחקים. כל פריט נשמר לבד,
// כדי ששני אנשים שמסמנים בו זמנית לא ימחקו זה לזה שינויים. עובדת רק עם חיבור לאינטרנט
const MAX_FAMILY_ITEMS = 200;
const NOT_FOUND = { message: 'הפריט לא נמצא' };
const NO_FAMILY = { message: 'עוד לא שויכת למשפחה בטיול הזה, אז אין רשימה משותפת' };

// הימים בטיול הנוכחי שאפשר לקנות בהם (בלי ימים בים)
const shopDays = () => new Set((currentTrip.get().days || []).filter((d) => !d.sea).map((d) => d.id));

const firstNames = async (items) => {
  const ids = [...new Set(items.flatMap((i) => [i.addedBy, i.boughtBy]).filter(Boolean).map(String))];
  const users = await User.find({ _id: { $in: ids } }).select('firstName').lean();
  return new Map(users.map((u) => [String(u._id), u.firstName]));
};
const toFamilyItem = (i, names) => ({
  id: String(i._id),
  text: i.text,
  forWhom: i.forWhom || '',
  day: i.day || '',
  bought: Boolean(i.bought),
  boughtBy: i.boughtBy ? names.get(String(i.boughtBy)) || '' : '',
  addedBy: names.get(String(i.addedBy)) || '',
});
const familyList = async (family) => {
  const items = await FamilyShoppingItem.find({ family }).sort({ createdAt: 1 }).lean();
  const names = await firstNames(items);
  return { items: items.map((i) => toFamilyItem(i, names)) };
};

// בודק את הטקסט, "למי" והיום. מחזיר הודעת שגיאה, או null כשהכול תקין
const fieldError = ({ text, forWhom, day }) => {
  if (!text) return 'צריך לכתוב מה לקנות';
  if (text.length > MAX_TEXT) return `פריט יכול להכיל עד ${MAX_TEXT} תווים`;
  if (forWhom.length > MAX_FOR) return `"למי" יכול להכיל עד ${MAX_FOR} תווים`;
  if (day && !shopDays().has(day)) return 'היום שנבחר לא קיים בטיול';
  return null;
};
const fieldsOf = (body, base = {}) => ({
  text: body.text === undefined ? base.text : String(body.text || '').trim(),
  forWhom: body.forWhom === undefined ? base.forWhom || '' : String(body.forWhom || '').trim(),
  day: body.day === undefined ? base.day || '' : String(body.day || ''),
});

const needFamily = (req, res, next) => {
  if (!req.user?.family) return res.status(400).json(NO_FAMILY);
  return next();
};
const loadItem = async (req, res) => {
  const item = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await FamilyShoppingItem.findOne({ _id: req.params.id, family: req.user.family })
    : null;
  if (!item) res.status(404).json(NOT_FOUND);
  return item;
};

router.get('/family', async (req, res) => {
  if (!req.user?.family) return res.json({ items: [], family: null });
  return res.json({ ...(await familyList(req.user.family)), family: req.user.family });
});

router.post('/family', needFamily, async (req, res) => {
  const fields = fieldsOf(req.body);
  const error = fieldError(fields);
  if (error) return res.status(400).json({ message: error });
  if (await FamilyShoppingItem.countDocuments({ family: req.user.family }) >= MAX_FAMILY_ITEMS) {
    return res.status(400).json({ message: `הרשימה המשותפת יכולה להכיל עד ${MAX_FAMILY_ITEMS} פריטים` });
  }
  await FamilyShoppingItem.create({ ...fields, family: req.user.family, addedBy: req.user._id });
  return res.status(201).json(await familyList(req.user.family));
});

// סימון "נקנה" (bought) או עריכה של הטקסט, "למי" והיום
router.put('/family/:id', needFamily, async (req, res) => {
  const item = await loadItem(req, res);
  if (!item) return undefined;
  const fields = fieldsOf(req.body, item);
  const error = fieldError(fields);
  if (error) return res.status(400).json({ message: error });
  item.set(fields);
  if (req.body.bought !== undefined) {
    item.bought = Boolean(req.body.bought);
    item.boughtBy = item.bought ? req.user._id : null;
  }
  await item.save();
  return res.json(await familyList(req.user.family));
});

router.delete('/family/:id', needFamily, async (req, res) => {
  const item = await loadItem(req, res);
  if (!item) return undefined;
  await item.deleteOne();
  return res.json(await familyList(req.user.family));
});

module.exports = router;
