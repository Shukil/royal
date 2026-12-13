import { scopedKey } from './tripSelection';

// רשימה קצרה לפני שיורדים מהספינה ביום נמל (PortDay.jsx). הסימונים אישיים ונשמרים רק בטלפון,
// כך שהרשימה עובדת גם בלי אינטרנט. נשמר רק היום האחרון, ויום נמל חדש מתחיל רשימה נקייה.
// בלי React, כדי שאפשר יהיה לבדוק (portChecklist.test.js)
export const CHECKLIST_KEY = 'portChecklist';

export const PORT_ITEMS = [
  { id: 'seapass', icon: '💳', text: 'כרטיס הספינה (SeaPass)', hint: 'בלעדיו לא עולים חזרה' },
  { id: 'id', icon: '🪪', text: 'תעודה מזהה וצילום של הדרכון', hint: 'הדרכון עצמו יכול להישאר בכספת בחדר' },
  { id: 'cash', icon: '💶', text: 'מזומן במטבע המקומי', hint: 'למוניות, שירותים וקניות קטנות' },
  { id: 'water', icon: '💧', text: 'בקבוק מים' },
  { id: 'sun', icon: '🧴', text: 'קרם הגנה וכובע' },
  { id: 'phone', icon: '🔋', text: 'טלפון טעון וסוללה ניידת', hint: 'עם המספר של הספינה ושעת החזרה' },
];

const storage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

// מה כבר סומן ביום הזה (מזהים מתוך PORT_ITEMS)
export const readChecked = (date, store = storage(), key = scopedKey(CHECKLIST_KEY)) => {
  try {
    const saved = JSON.parse(store?.getItem(key) || 'null');
    if (!saved || saved.date !== date || !Array.isArray(saved.done)) return [];
    return saved.done.filter((id) => PORT_ITEMS.some((i) => i.id === id));
  } catch {
    return [];
  }
};

// מסמן או מבטל פריט, ומחזיר את הרשימה החדשה
export const toggleChecked = (date, id, store = storage(), key = scopedKey(CHECKLIST_KEY)) => {
  const done = readChecked(date, store, key);
  const next = done.includes(id) ? done.filter((d) => d !== id) : [...done, id];
  try {
    store?.setItem(key, JSON.stringify({ date, done: next }));
  } catch {
    // בלי אחסון הסימון נשאר רק עד שהדף נסגר
  }
  return next;
};
