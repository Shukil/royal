const express = require('express');
const { myMember, updateMember } = require('../utils/members');
const auth = require('../middleware/auth');
// הרשימה שכל נוסע מקבל עד שהוא עורך אותה בפעם הראשונה, לפי סוג הטיול
const { defaultItems } = require('../utils/packingDefaults');
const router = express.Router();

const MAX_ITEMS = 100;
const MAX_TEXT = 200;


const toResponse = (user) => ({
  items: user.personalChecklist
    ? user.personalChecklist.map((i) => ({ id: i._id, text: i.text, done: i.done }))
    : defaultItems().map((text, idx) => ({ id: `default-${idx}`, text, done: false })),
  isDefault: !user.personalChecklist,
});

// קורא/מעדכן רק את שדה הרשימה (בלי לטעון סיסמה ושאר פרטי המשתמש)
const FIELD = 'personalChecklist';
const respond = (res, user) =>
  user ? res.json(toResponse(user)) : res.status(401).json({ message: 'יש להתחבר' });

router.use(auth);

// הרשימה של המשתמש המחובר
router.get('/', async (req, res) => {
  respond(res, await myMember(req.userId, FIELD));
});

// שמירת הרשימה כולה (הוספה, עריכה, מחיקה וסימון נשלחים יחד)
router.put('/', async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ message: 'פורמט הרשימה אינו תקין' });
  if (items.length > MAX_ITEMS) {
    return res.status(400).json({ message: `הרשימה יכולה להכיל עד ${MAX_ITEMS} פריטים` });
  }

  const clean = [];
  for (const item of items) {
    const text = String(item?.text || '').trim();
    if (!text) return res.status(400).json({ message: 'לא ניתן לשמור פריט ריק' });
    if (text.length > MAX_TEXT) return res.status(400).json({ message: `פריט יכול להכיל עד ${MAX_TEXT} תווים` });
    clean.push({ text, done: Boolean(item.done) });
  }

  const user = await updateMember(req.userId, { $set: { [FIELD]: clean } }, FIELD);
  respond(res, user);
});

// חזרה לרשימת ברירת המחדל
router.delete('/', async (req, res) => {
  const user = await updateMember(req.userId, { $unset: { [FIELD]: 1 } }, FIELD);
  respond(res, user);
});

module.exports = router;
