// איזה טיול מוצג באתר במכשיר הזה. משתמש יכול להיות חבר בכמה טיולים (routes/trips.js בשרת),
// והוא בוחר ביניהם בתפריט או בדף "הטיולים שלי". הבחירה נשמרת במכשיר, וכל בקשה לשרת יוצאת
// עם ?trip=<מזהה> (api.js), כך שהשרת מחזיר רק את הנתונים של הטיול הזה, ורק אם המשתמש חבר בו.
//
// הטיול הראשי (ההפלגה) לא נשמר כבחירה: בלי בחירה השרת מציג אותו לכל מי שחבר בו, וכל מה שנשמר
// במכשיר לפני שהיו כמה טיולים (הלו״ז, התור של שינויים בלי אינטרנט, רשימת הקניות) נשאר שלו.
// לכל טיול אחר המפתחות במכשיר מקבלים סיומת משלו (scopedKey), כך שהנתונים של טיולים לא מתערבבים.
//
// מעבר לטיול אחר שומר את הבחירה ופותח את האתר מחדש (tripSwitch.js), כדי שכל הדפים והנתונים
// השמורים יתחלפו יחד. בלי React ובלי api, כדי שאפשר יהיה לבדוק (tripSelection.test.js)
// ולייבא מכל מקום בלי מעגל
export const SELECTED_KEY = 'selectedTrip';
export const TRIP_PARAM = 'trip';

const storage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const readSelection = (store = storage()) => {
  try {
    const id = store?.getItem(SELECTED_KEY);
    return id && /^[a-f0-9]{24}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
};

export const writeSelection = (id, store = storage()) => {
  try {
    if (id) store?.setItem(SELECTED_KEY, String(id));
    else store?.removeItem(SELECTED_KEY);
  } catch {
    // בלי אחסון נשארים בטיול שהשרת בוחר
  }
};

// הטיול שנבחר (null: הטיול שהשרת בוחר, ההפלגה למי שחבר בה)
export const currentTripId = () => readSelection();

// קישור מהתראה של טיול אחר (השרת מוסיף ?trip= לכתובת, utils/push.js): עוברים לטיול של ההתראה
// עוד לפני שהדפים נטענים, ומורידים את הפרמטר מהכתובת. מי שלא חבר בטיול מקבל מהשרת "אין גישה",
// והבחירה מתבטלת (api.js)
export const adoptTripFromUrl = (win = typeof window === 'undefined' ? null : window, store = storage()) => {
  if (!win?.location) return false;
  try {
    const url = new URL(win.location.href);
    const id = url.searchParams.get(TRIP_PARAM);
    if (!id) return false;
    url.searchParams.delete(TRIP_PARAM);
    win.history?.replaceState(win.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    if (!/^[a-f0-9]{24}$/i.test(id) || readSelection(store) === id) return false;
    writeSelection(id, store);
    return true;
  } catch {
    return false;
  }
};
adoptTripFromUrl();

// לשונית אחרת עברה לטיול אחר: גם הלשונית הזאת נפתחת מחדש, כדי לא לערבב בין טיולים
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === SELECTED_KEY) window.location.reload();
  });
}

// מפתח לאחסון במכשיר: כמו שהיה לטיול הראשי, ועם סיומת לכל טיול אחר
export const scopedKey = (base, id = currentTripId()) => (id ? `${base}@${id}` : base);

// מוסיף ?trip= לכתובת בקשה, כמו ש-api.js מוסיף לכל בקשה (למשל לעותק שנשמר לשימוש בלי אינטרנט)
export const withTripParam = (url, id = currentTripId()) => {
  if (!id || new RegExp(`[?&]${TRIP_PARAM}=`).test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${TRIP_PARAM}=${encodeURIComponent(id)}`;
};

// מה לשמור כבחירה כשעוברים לטיול: כלום לטיול הראשי, ואת המזהה לכל טיול אחר
export const selectionFor = (summary) => (summary && !summary.primary ? String(summary.id) : null);

// אחרי התחברות או הרשמה: משתמש שהטיול שלו אינו ההפלגה (למשל נרשם עם קוד של טיול אחר) מקבל
// בחירה קבועה, כדי שהנתונים שלו במכשיר יישמרו תחת הטיול שלו גם אם יצטרף בהמשך להפלגה.
// מחזיר את הבחירה החדשה, או null אם לא צריך לשנות
export const pinFor = (user, selected = currentTripId()) => {
  if (selected || !user?.tripId || !Array.isArray(user.trips)) return null;
  const mine = user.trips.find((t) => String(t.id) === String(user.tripId));
  return mine && !mine.primary ? String(mine.id) : null;
};

// הטיול שמוצג עכשיו מתוך הטיולים של המשתמש (user.trips מהשרת)
export const shownTrip = (user) => {
  const trips = Array.isArray(user?.trips) ? user.trips : [];
  return trips.find((t) => String(t.id) === String(user?.tripId)) || null;
};

// קישור הזמנה לטיול: מי שכבר רשום מצטרף, ומי שעוד לא נרשם עובר להרשמה עם הקוד (Join.jsx)
export const inviteLink = (code, origin = typeof window === 'undefined' ? '' : window.location.origin) =>
  `${origin}/join?code=${encodeURIComponent(code)}`;
