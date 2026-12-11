// תקלות בטעינת דף (ErrorBoundary.jsx).
// אחרי שעולה גרסה חדשה של האתר, דף שכבר היה פתוח מבקש קבצים של הגרסה הישנה שכבר לא קיימים בשרת,
// והטעינה נכשלת. במקרה כזה טוענים את הדף מחדש פעם אחת, כדי לקבל את הגרסה החדשה.
// אם זה קרה שוב תוך דקה, או שאין חיבור, לא טוענים שוב (כדי לא להיתקע בלולאה) ומציגים מסך הסבר

// ההודעות של Chrome, Safari ו-Firefox כשקובץ של דף לא נטען
const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Expected a JavaScript module script/i;

export const isChunkLoadError = (error) => {
  if (!error) return false;
  if (error.name === 'ChunkLoadError') return true;
  return CHUNK_ERROR_RE.test(String(error.message ?? error));
};

const RELOAD_KEY = 'chunk-reload-at';
export const RELOAD_GAP = 60 * 1000;

// טוענים מחדש רק כשיש חיבור, ורק אם לא ניסינו כבר בדקה האחרונה
export const shouldReloadForChunkError = ({ online, lastReloadAt, now }) => {
  if (!online) return false;
  const last = Number(lastReloadAt) || 0;
  return !last || now - last >= RELOAD_GAP || now < last;
};

const readLast = (storage) => {
  try {
    return storage.getItem(RELOAD_KEY);
  } catch {
    return null;
  }
};
const writeLast = (storage, now) => {
  try {
    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    // בלי אחסון (מצב פרטי) פשוט לא זוכרים, והניסיון הבא יוצג כמסך שגיאה
  }
};

// מחזיר true אם הדף נטען מחדש. reload הוא reloadPage מ-appUpdate.js (שמפעיל קודם גרסה חדשה שמחכה)
export const reloadOnceForNewVersion = ({
  reload,
  storage = globalThis.sessionStorage,
  online = globalThis.navigator?.onLine ?? true,
  now = Date.now(),
} = {}) => {
  if (!storage || !shouldReloadForChunkError({ online, lastReloadAt: readLast(storage), now })) return false;
  writeLast(storage, now);
  reload();
  return true;
};

// מה מציגים במסך השגיאה
export const errorScreenText = ({ chunk, online }) => {
  if (chunk && !online) {
    return {
      title: 'הדף הזה לא נשמר במכשיר',
      body: 'אין עכשיו חיבור לאינטרנט, והדף הזה עוד לא נשמר בטלפון. אפשר לחזור לדף הבית, ולנסות שוב כשיחזור חיבור.',
    };
  }
  if (chunk) {
    return {
      title: 'האתר התעדכן',
      body: 'יש גרסה חדשה של האתר, והדף הזה צריך להיטען מחדש כדי להיפתח.',
    };
  }
  return {
    title: 'משהו השתבש בדף הזה',
    body: 'אפשר לטעון את הדף מחדש או לחזור לדף הבית. המידע ששמרת נשאר.',
  };
};
