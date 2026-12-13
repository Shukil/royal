import api, { API_BASE } from './api';
import { RATES_URL } from './CurrencyRates';
import { allTiles, apiPaths, mapSize, photoUrls } from './offlinePlan';
import { WARNINGS_URL } from './TravelWarning';
import { scopedKey, withTripParam } from './tripSelection';

// ===== "להתכונן להפלגה": שומר בטלפון את כל מה שצריך בלי אינטרנט =====
// האתר עצמו (כל הדפים) כבר נשמר מראש (vite.config.js). אבל נתונים מהשרת, מפות ותמונות נשמרים רק
// כשפותחים את הדף שלהם. לפני העלייה לספינה הכפתור טוען הכול פעם אחת, כשעוד יש אינטרנט טוב:
// הלו״ז וכל אירוע בו, התוכנית לכל יום, המשימות, הצ׳ק ליסטים, נקודות המפגש בימי הנמל, שעון הספינה,
// המפות במדריכים, התמונות, שערי המטבע ואזהרות המסע.
// הכול נטען דרך אותן כתובות שהדפים עצמם משתמשים בהן, כך שה-Service Worker שומר אותן באותו מקום.
// השרת מחזיר רק מה שמותר למשתמש המחובר (האירועים שלו, החדר שלו), אז גם כאן נשמר רק זה

// ===== הרצה =====
const API_CACHE = 'api';
const API_TIMEOUT = 60 * 1000; // השרת ב-Render עלול להתעורר עד דקה

// מריץ משימות במקביל, עד limit בכל רגע
const runPool = async (items, limit, work) => {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next;
      next += 1;
      await work(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
};

const hasCaches = () => typeof caches !== 'undefined';

// אם ה-Service Worker לא שמר את התשובה (למשל בכניסה הראשונה, לפני שהוא פעיל), שומרים אותה כאן
const ensureCached = async (cacheName, url, makeResponse) => {
  if (!hasCaches()) return false;
  if (await caches.match(url, { ignoreVary: true })) return true;
  const response = await makeResponse();
  if (!response) return false;
  await (await caches.open(cacheName)).put(url, response);
  return true;
};

const fetchFile = async (cacheName, url) => {
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error(`${res.status}`);
  return ensureCached(cacheName, url, () => res.clone());
};

const getJson = async (path) => {
  const res = await api.get(path, { timeout: API_TIMEOUT });
  // אותה כתובת שהבקשה יצאה אליה, עם הטיול שנבחר (api.js), כדי שהעותק יימצא בלי אינטרנט
  await ensureCached(API_CACHE, withTripParam(`${API_BASE}${path}`), () =>
    new Response(JSON.stringify(res.data), { headers: { 'Content-Type': 'application/json' } }),
  );
  return res.data;
};

// האם קבצי האתר עצמו כבר שמורים (workbox-precache-...)
const siteFilesSaved = async () => {
  if (!hasCaches()) return false;
  const keys = await caches.keys();
  return keys.some((k) => k.startsWith('workbox-precache'));
};

const waitForServiceWorker = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  const ready = navigator.serviceWorker.ready.then(() => true);
  const timeout = new Promise((resolve) => setTimeout(() => resolve(false), 15000));
  return Promise.race([ready, timeout]);
};

// לכל טיול הכנה משלו (tripSelection.js)
const PREP_KEY = scopedKey('preparedForCruise');

export const getPrepared = (userId) => {
  try {
    const all = JSON.parse(localStorage.getItem(PREP_KEY) || '{}');
    return all[userId] || null;
  } catch {
    return null;
  }
};

const savePrepared = (userId, record) => {
  try {
    const all = JSON.parse(localStorage.getItem(PREP_KEY) || '{}');
    all[userId] = record;
    localStorage.setItem(PREP_KEY, JSON.stringify(all));
  } catch {
    // בלי אחסון פשוט לא נזכור מתי הכנו
  }
};

// השלבים, בסדר הזה. onProgress מקבל { phase, done, total }
export const PHASES = {
  site: 'קבצי האתר',
  api: 'הלו״ז, התוכנית, המשימות והצ׳ק ליסטים',
  extras: 'שערי מטבע ואזהרות מסע',
  maps: 'מפות המדריכים',
  photos: 'תמונות',
};

export const prepareForCruise = async ({ user, onProgress = () => {} }) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
  const userId = String(user.id);
  const result = { at: Date.now() };

  // 1. האתר עצמו, וביקשה מהדפדפן לא למחוק את מה שנשמר כשהמקום בטלפון מתמלא
  onProgress({ phase: 'site', done: 0, total: 1 });
  const sw = await waitForServiceWorker();
  result.site = sw && (await siteFilesSaved());
  result.persisted = Boolean(await navigator.storage?.persist?.().catch(() => false));
  onProgress({ phase: 'site', done: 1, total: 1 });

  // 2. נתונים מהשרת. קודם הלו״ז (שגם מעיר את השרת), ואז כל השאר לפי האירועים שבו
  let events = [];
  let apiOk = 0;
  let firstFailed = false;
  try {
    events = (await getJson('/events')).events || [];
    apiOk += 1;
  } catch {
    firstFailed = true;
  }
  const paths = apiPaths({ user, events }).filter((p) => p !== '/events');
  const apiTotal = paths.length + 1;
  onProgress({ phase: 'api', done: apiOk, total: apiTotal });
  if (!firstFailed) {
    let count = apiOk;
    await runPool(paths, 4, async (path) => {
      try {
        await getJson(path);
        apiOk += 1;
      } catch {
        // נספר כחסר
      }
      count += 1;
      onProgress({ phase: 'api', done: count, total: apiTotal });
    });
  }
  result.api = { ok: apiOk, total: apiTotal };

  // 3. שערי מטבע ואזהרות מסע
  const extras = [RATES_URL, WARNINGS_URL];
  let extrasOk = 0;
  onProgress({ phase: 'extras', done: 0, total: extras.length });
  await runPool(extras, 2, async (url, i) => {
    try {
      if (await fetchFile(i === 0 ? 'rates' : 'travel-warnings', url)) extrasOk += 1;
    } catch {
      // לא חובה
    }
    onProgress({ phase: 'extras', done: extrasOk, total: extras.length });
  });
  result.extras = { ok: extrasOk, total: extras.length };

  // 4. מפות (2 בקשות במקביל לכל היותר, כמו שמבקשת מדיניות השימוש של OpenStreetMap)
  const size = typeof window === 'undefined' ? { width: 360, height: 440 } : mapSize(window.innerWidth, window.innerHeight);
  const tiles = allTiles(size);
  result.maps = await fetchAll('maps', 'map-tiles', tiles, 2, onProgress);

  // 5. תמונות
  result.photos = await fetchAll('photos', 'photos', photoUrls(), 3, onProgress);

  // כמה מקום תופס כל מה שנשמר
  const estimate = await navigator.storage?.estimate?.().catch(() => null);
  if (estimate?.usage) result.usageMb = Math.round(estimate.usage / (1024 * 1024));

  savePrepared(userId, result);
  return result;
};

const fetchAll = async (phase, cacheName, urls, limit, onProgress) => {
  let ok = 0;
  let count = 0;
  onProgress({ phase, done: 0, total: urls.length });
  await runPool(urls, limit, async (url) => {
    try {
      if (await fetchFile(cacheName, url)) ok += 1;
    } catch {
      // נספר כחסר
    }
    count += 1;
    onProgress({ phase, done: count, total: urls.length });
  });
  return { ok, total: urls.length };
};
