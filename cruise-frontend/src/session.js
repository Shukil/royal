import { useSyncExternalStore } from 'react';

// פרטי ההתחברות שנשמרים בדפדפן. כל הגישה ל-localStorage עוברת כאן,
// ועטופה ב-try/catch כי בחלון פרטי או כשהאחסון חסום הגישה עלולה לזרוק שגיאה
const TOKEN_KEY = 'token';
const USER_KEY = 'user';
const CHANGE = 'session-change';

const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // בלי אחסון המשתמש פשוט לא יישאר מחובר
  }
};

// מודיע לרכיבים שמשתמשים ב-useUser שהפרטים השתנו
const changed = () => window.dispatchEvent(new Event(CHANGE));

export const getToken = () => read(TOKEN_KEY);

// אותו אובייקט כל עוד הטקסט השמור לא השתנה (useSyncExternalStore דורש את זה)
let cachedRaw;
let cachedUser = null;
export const getUser = () => {
  const raw = read(USER_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedUser = JSON.parse(raw || 'null');
    } catch {
      cachedUser = null;
    }
  }
  return cachedUser;
};

export const saveSession = (token, user) => {
  write(TOKEN_KEY, token);
  write(USER_KEY, JSON.stringify(user));
  changed();
};

// פרטים עדכניים מהשרת (/auth/me) או טוקן חדש אחרי החלפת סיסמה, בלי להתחבר מחדש
export const saveUser = (user) => {
  write(USER_KEY, JSON.stringify(user));
  changed();
};
export const saveToken = (token) => {
  write(TOKEN_KEY, token);
  changed();
};

export const clearSession = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // אין מה לנקות
  }
  // הנתונים מהשרת שנשמרו לשימוש בלי אינטרנט (vite.config.js) שייכים למשתמש שהתנתק
  if (typeof caches !== 'undefined') caches.delete('api').catch(() => {});
  changed();
};

// המשתמש המחובר, ומתעדכן כשהפרטים משתנים (גם בלשונית אחרת)
const subscribe = (onChange) => {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener('storage', onChange);
  };
};
// לקוד שלא ב-React (למשל tripSync.js): נקרא בכל שינוי בהתחברות
export const subscribeSession = subscribe;
export const useUser = () => useSyncExternalStore(subscribe, getUser, () => null);
export const useToken = () => useSyncExternalStore(subscribe, getToken, () => null);

// מה שכתוב בתוך הטוקן: מתי הוא פג (exp, במילישניות) והאם סימנו "השאר אותי מחובר" (remember).
// טוקנים ישנים בלי הסימון היו של 30 יום, אז הם נחשבים "השאר אותי מחובר" (כמו בשרת)
export const tokenInfo = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return { exp: payload.exp * 1000, issued: payload.iat * 1000, remember: payload.r !== false };
  } catch {
    return null;
  }
};

// ===== מתי מתנתקים ומתי מחדשים את הטוקן (useSessionTimeout ב-App.jsx) =====
// בלי "השאר אותי מחובר": ניתוק אחרי 15 דקות בלי שימוש, וחידוש כשנשארו פחות מ-10 דקות לטוקן.
// עם הסימון: חידוש פעם ביום כשיש אינטרנט (השרת נותן עוד 30 יום, ולפני הטיול עד אחרי הטיול)
export const IDLE_LIMIT = 15 * 60 * 1000;
export const RENEW_WHEN_LEFT = 10 * 60 * 1000;
export const RENEW_REMEMBER_AFTER = 24 * 60 * 60 * 1000;
// אחרי ניסיון חידוש שנכשל (למשל Wi-Fi של ספינה בלי אינטרנט) מחכים 5 דקות, כדי לא לשלוח בקשות בכל לחיצה
export const RETRY_AFTER = 5 * 60 * 1000;

// האם הגיע הזמן להתנתק, בכפוף לאישור שהשרת באמת זמין (confirmLogOut למטה). info מ-tokenInfo;
// online לפי navigator.onLine, שאומר רק שיש רשת ולא שיש אינטרנט.
// עם "השאר אותי מחובר" רק כשהטוקן פג. בלי חיבור לא מתנתקים בכלל: אי אפשר להתחבר מחדש בלי שרת,
// והלו״ז השמור צריך להישאר (ראו App.jsx)
export const shouldLogOut = (info, { now, lastActivity, online }) => {
  if (!online) return false;
  if (info.remember) return now >= info.exp;
  return now - lastActivity >= IDLE_LIMIT || now >= info.exp;
};

// האם לבקש מהשרת טוקן חדש: רק עם חיבור, כשהטוקן עוד תקף, ולא סמוך לניסיון קודם (lastTry).
// בלי "השאר אותי מחובר" כשנשארו פחות מ-10 דקות; עם הסימון כשהטוקן נוצר לפני יותר מיום
export const shouldRenew = (info, { now, online, lastTry = 0 }) => {
  if (!online || info.exp <= now || now - lastTry < RETRY_AFTER) return false;
  if (info.remember) return now - (info.issued || 0) >= RENEW_REMEMBER_AFTER;
  return info.exp - now <= RENEW_WHEN_LEFT;
};

// מתנתק רק אם השרת עונה. על Wi-Fi של ספינה הטלפון "מחובר" (navigator.onLine) גם כשאין אינטרנט,
// ואז ניתוק היה מוחק את הלו״ז ופרטי החדר השמורים בלי אפשרות להתחבר מחדש עד הנמל.
// reachable: בדיקה שהשרת עונה (serverReachable ב-api.js). token: הטוקן שבגללו מתנתקים;
// אם בינתיים נשמר טוקן אחר (חידוש או התחברות מחדש), לא מתנתקים. מחזיר האם התנתק
export const confirmLogOut = async (token, reachable) => {
  if (!(await reachable())) return false;
  if (getToken() !== token) return false;
  clearSession();
  return true;
};

// הפעילות האחרונה באתר במכשיר הזה (לניתוק אחרי 15 דקות בלי שימוש, App.jsx).
// נשמרת כדי שגם סגירה ופתיחה של האפליקציה בלי אינטרנט לא יאפסו את הספירה
const ACTIVITY_KEY = 'lastActivity';
export const getLastActivity = () => Number(read(ACTIVITY_KEY)) || 0;
export const saveLastActivity = (time) => write(ACTIVITY_KEY, String(time));

// שם פרטי ושם משפחה, גם למשתמשים שנשמרו לפני שהשדות האלה נוספו (רק name מלא)
export const firstNameOf = (user) => (user?.firstName || user?.name?.split(' ')[0] || '').trim();
export const lastNameOf = (user) => (user?.lastName || user?.name?.split(' ').slice(1).join(' ') || '').trim();
