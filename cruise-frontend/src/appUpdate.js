// גרסה חדשה של האתר (Service Worker, vite.config.js).
// גרסה חדשה לא נכנסת לבד ולא מרעננת את הדף באמצע שימוש. היא מחכה, ומוצגת שאלה קטנה
// (UpdatePrompt.jsx). מי שעונה "אחר כך" יקבל אותה בפעם הבאה שהאתר נסגר לגמרי ונפתח מחדש.
// הרישום עצמו נעשה ב-main.jsx; כאן רק המצב והחלטות, כדי שאפשר לבדוק אותם (appUpdate.test.js)
import { embarkDay, lastDay } from './tripSchedule';

let waiting = false; // גרסה חדשה הורדה ומחכה
let dismissed = false; // ענו "אחר כך" בביקור הזה
let updater = null; // updateSW מ-virtual:pwa-register
const listeners = new Set();
const notify = () => listeners.forEach((l) => l());

export const subscribeUpdate = (onChange) => {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
};
export const isUpdateWaiting = () => waiting;
export const shouldShowUpdatePrompt = () => waiting && !dismissed;

export const setUpdater = (fn) => {
  updater = fn;
};
export const markUpdateWaiting = () => {
  if (waiting) return;
  waiting = true;
  notify();
};
export const dismissUpdate = () => {
  dismissed = true;
  notify();
};

// מפעילים את הגרסה שמחכה; הדף נטען מחדש כשהיא נכנסת
export const applyUpdate = () => {
  if (!updater) return false;
  dismissed = true;
  notify();
  updater(true);
  return true;
};

// טעינה מחדש: אם יש גרסה שמחכה, נכנסים אליה. אחרת טעינה רגילה
export const reloadPage = (reload = () => globalThis.location.reload()) => {
  if (waiting && applyUpdate()) return;
  reload();
};

// ימי ההפלגה, מיום העלייה לספינה ועד יום הירידה (כולל), לפי התאריך במכשיר
export const isCruiseDate = (date) => date >= embarkDay.date && date <= lastDay.date;

export const localDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// בדיקה יזומה לגרסה חדשה כשחוזרים לאתר. לא בודקים בלי חיבור, במצב חיסכון בנתונים,
// ולא בימי ההפלגה, כדי לא להוריד קבצים על ה-Wi-Fi בתשלום של הספינה.
// (הדפדפן עצמו עדיין בודק כשפותחים את האתר, ומוריד רק את הקבצים שהשתנו)
export const shouldCheckForUpdate = ({ visible, online, saveData, date }) =>
  Boolean(visible && online && !saveData && !isCruiseDate(date));

// לבדיקות בלבד
export const resetUpdateState = () => {
  waiting = false;
  dismissed = false;
  updater = null;
  listeners.clear();
};
