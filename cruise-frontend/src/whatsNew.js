import { scopedKey } from './tripSelection';

// "מה חדש מאז הביקור הקודם" (WhatsNew.jsx): מתי סימנו "ראיתי" נשמר במכשיר, לכל טיול בנפרד,
// והשרת מחזיר מה אחרים הוסיפו מאז (routes/whatsNew.js). בלי React, כדי שאפשר יהיה לבדוק (whatsNew.test.js)
export const SEEN_KEY = 'whatsNewSeen';

const storage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

// מתי סימנו "ראיתי" בפעם האחרונה (טקסט ISO), או null בביקור הראשון
export const readSeen = (store = storage(), key = scopedKey(SEEN_KEY)) => {
  try {
    const value = store?.getItem(key);
    return value && !Number.isNaN(Date.parse(value)) ? value : null;
  } catch {
    return null;
  }
};

export const markSeen = (now = new Date(), store = storage(), key = scopedKey(SEEN_KEY)) => {
  try {
    store?.setItem(key, new Date(now).toISOString());
  } catch {
    // בלי אחסון הכרטיס יופיע שוב בטעינה הבאה
  }
};

// מה יש בכל סוג, באותו סדר שבו מוצגות השורות
const KINDS = [
  { kind: 'plan', icon: '🗓️', to: '/plan', one: 'פריט חדש בתוכנית', many: (n) => `${n} פריטים חדשים בתוכנית` },
  { kind: 'events', icon: '📅', to: '/schedule', one: 'אירוע חדש בלו״ז', many: (n) => `${n} אירועים חדשים בלו״ז` },
  { kind: 'polls', icon: '📊', to: '/polls', one: 'סקר חדש', many: (n) => `${n} סקרים חדשים` },
  { kind: 'tasks', icon: '✅', to: '/tasks', one: 'משימה חדשה', many: (n) => `${n} משימות חדשות` },
  { kind: 'photos', icon: '📸', to: '/journal', one: 'תמונה חדשה ביומן', many: (n) => `${n} תמונות חדשות ביומן` },
];

// השורות של הכרטיס: רק סוגים שיש בהם משהו חדש, עם עד שלושה שמות (לתמונות רק המספר)
export const whatsNewRows = (data) =>
  KINDS.filter(({ kind }) => data?.[kind]?.count > 0).map(({ kind, icon, to, one, many }) => {
    const { count, latest = [] } = data[kind];
    const names = kind === 'photos' ? [] : latest.map((i) => i.title).filter(Boolean);
    return { kind, icon, to, text: count === 1 ? one : many(count), names };
  });

// "מאז אתמול ב-18:30" / "מאז 12.8 ב-09:00"
export const sinceLabel = (iso, now = new Date()) => {
  const at = new Date(iso);
  const time = at.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  const day = (d) => d.toDateString();
  if (day(at) === day(now)) return `מאז היום ב-${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(at) === day(yesterday)) return `מאז אתמול ב-${time}`;
  return `מאז ${at.getDate()}.${at.getMonth() + 1} ב-${time}`;
};
