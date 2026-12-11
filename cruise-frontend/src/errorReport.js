import { API_BASE } from './api';
import { isChunkLoadError } from './pageErrors';

// דיווח על תקלות באתר לשרת (routes/clientErrors.js), כדי שמנהלים יראו אותן בדף "תקלות באתר"
// גם אם אף אחד לא סיפר. נשלחים רק סוג התקלה, ההודעה הטכנית, הדף (בלי פרמטרים), גרסת האתר
// וסוג המכשיר, בלי שם, מייל, חדר או משפחה.
// אותה תקלה נשלחת פעם אחת בכמה שעות, ועד DAILY_LIMIT דיווחים ביום מכל מכשיר.
// בלי חיבור (על הספינה) הדיווח נשמר בטלפון ונשלח כשהחיבור חוזר

const SENT_KEY = 'error-reports-sent';
const PENDING_KEY = 'error-reports-pending';
export const REPEAT_GAP = 6 * 60 * 60 * 1000;
export const DAILY_LIMIT = 20;
export const MAX_PENDING = 10;
const DAY = 24 * 60 * 60 * 1000;

export const APP_VERSION = (import.meta.env?.VITE_APP_VERSION || 'dev').slice(0, 20);

// הודעות שלא אומרות כלום או לא קשורות לאתר (תוספים של הדפדפן, אזהרה ידועה של הדפדפן)
const IGNORED_RE = /^Script error\.?$|ResizeObserver loop|chrome-extension:|moz-extension:|safari-extension:/i;

// שורה אחת, בלי מייל, מספר ארוך ופרמטרים של כתובת
export const cleanText = (value, max = 300) => String(value ?? '')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\S+@\S+/g, '…')
  .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/g, '$1')
  .replace(/\+?\d[\d\s\-./]{5,}\d/g, '…')
  .slice(0, max);

// הדף בלי פרמטרים, ומזהים מוחלפים ב-:id
export const cleanPage = (pathname) => String(pathname ?? '')
  .split(/[?#]/)[0]
  .split('/')
  .map((part) => (/^[0-9a-f]{24}$/i.test(part) || /\d{3,}/.test(part) ? ':id' : part))
  .join('/')
  .slice(0, 100);

// סוג המכשיר והדפדפן בלבד, למשל "iPhone · Safari"
export const deviceOf = (ua = '') => {
  const os = /iPhone|iPod/.test(ua) ? 'iPhone'
    : /iPad/.test(ua) ? 'iPad'
      : /Android/.test(ua) ? 'Android'
        : /Windows/.test(ua) ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
            : /Linux/.test(ua) ? 'Linux' : 'אחר';
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung'
    : /EdgA?\//.test(ua) ? 'Edge'
      : /CriOS|Chrome\//.test(ua) ? 'Chrome'
        : /FxiOS|Firefox\//.test(ua) ? 'Firefox'
          : /Safari\//.test(ua) ? 'Safari' : 'אחר';
  return `${os} · ${browser}`;
};

// הדיווח עצמו. kind: 'screen' (מסך השגיאה הופיע), 'chunk' (דף לא נטען), 'script' (שגיאה בקוד)
export const buildReport = ({ kind, error, pathname, userAgent = '', online = true }) => {
  const raw = error?.message ?? error;
  const name = error?.name && error.name !== 'Error' ? `${error.name}: ` : '';
  const message = cleanText(`${name}${raw ?? ''}`);
  if (message.length < 2 || IGNORED_RE.test(message)) return null;
  return {
    kind: kind === 'screen' && isChunkLoadError(error) ? 'chunk' : kind,
    message,
    page: cleanPage(pathname),
    version: APP_VERSION,
    device: deviceOf(userAgent),
    offline: !online,
  };
};

const reportKey = (report) => `${report.kind}|${report.message.replace(/\d+/g, '#')}`;

const read = (storage, key, fallback) => {
  try {
    return JSON.parse(storage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (storage, key, value) => {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // בלי אחסון (מצב פרטי) פשוט לא זוכרים
  }
};

// האם לשלוח: לא אותה תקלה שוב בתוך REPEAT_GAP, ולא יותר מ-DAILY_LIMIT ביום. אם כן, רושם שנשלחה
export const takeSlot = (report, storage, now = Date.now()) => {
  const sent = read(storage, SENT_KEY, {});
  const recent = Object.fromEntries(Object.entries(sent).filter(([, at]) => now - at < DAY && at <= now));
  const key = reportKey(report);
  if (recent[key] && now - recent[key] < REPEAT_GAP) return false;
  if (Object.keys(recent).length >= DAILY_LIMIT) return false;
  recent[key] = now;
  write(storage, SENT_KEY, recent);
  return true;
};

export const addPending = (report, storage) => {
  const pending = read(storage, PENDING_KEY, []);
  write(storage, PENDING_KEY, [...(Array.isArray(pending) ? pending : []), report].slice(-MAX_PENDING));
};

const post = (report, fetchImpl) =>
  fetchImpl(`${API_BASE}/client-errors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(report),
    keepalive: true,
  }).then((res) => {
    // 4xx: הדיווח לא תקין או שנשלחו יותר מדי, אין טעם לשלוח שוב
    if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
  });

// שולח, ואם אין חיבור שומר לשליחה מאוחרת
export const sendReport = async (report, { storage, fetchImpl = globalThis.fetch } = {}) => {
  try {
    await post(report, fetchImpl);
    return true;
  } catch {
    addPending(report, storage);
    return false;
  }
};

// שולח את מה שנשמר בלי חיבור. מה שלא נשלח נשאר לפעם הבאה
export const flushPending = async ({ storage, fetchImpl = globalThis.fetch } = {}) => {
  const pending = read(storage, PENDING_KEY, []);
  if (!Array.isArray(pending) || !pending.length) return 0;
  write(storage, PENDING_KEY, []);
  let sent = 0;
  for (const report of pending) {
    if (await sendReport(report, { storage, fetchImpl })) sent += 1;
  }
  return sent;
};

const browserStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

// נקרא ממסך השגיאה (ErrorBoundary.jsx) ומהמאזין לשגיאות בקוד. לא זורק אף פעם
export const reportError = (kind, error) => {
  try {
    const storage = browserStorage();
    if (!storage) return;
    const report = buildReport({
      kind,
      error,
      pathname: window.location.pathname,
      userAgent: navigator.userAgent,
      online: navigator.onLine,
    });
    if (!report || !takeSlot(report, storage)) return;
    if (!navigator.onLine) addPending(report, storage);
    else sendReport(report, { storage });
  } catch {
    // דיווח שנכשל לא אמור לשבור כלום
  }
};

// מופעל פעם אחת (main.jsx): שגיאות בקוד שלא נתפסו, ושליחה של דיווחים שחיכו לחיבור
export const startErrorReporting = () => {
  window.addEventListener('error', (event) => {
    // שגיאה בטעינת קובץ (תמונה, סקריפט) מגיעה בלי error, ואין בה מה לדווח
    if (event.error) reportError('script', event.error);
  });
  const flush = () => {
    const storage = browserStorage();
    if (storage && navigator.onLine) flushPending({ storage }).catch(() => {});
  };
  window.addEventListener('online', flush);
  flush();
};
