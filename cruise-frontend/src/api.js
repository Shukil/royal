import axios from 'axios';
import { clearSession, getToken } from './session';
import { TRIP_PARAM, currentTripId, writeSelection } from './tripSelection';

// כתובת השרת. אפשר לשנות בלי לגעת בקוד דרך VITE_API_URL בקובץ .env של הפרונטנד
export const API_BASE = import.meta.env.VITE_API_URL || 'https://royal-q8gn.onrender.com/api';

// כל הקריאות לשרת עוברות דרך המופע הזה, שמצרף אוטומטית את טוקן ההתחברות
const api = axios.create({ baseURL: API_BASE });

// ===== "השרת מתעורר" =====
// השרת ב-Render נרדם אחרי רבע שעה בלי בקשות, והבקשה הראשונה אחרי זה לוקחת עד דקה.
// כשבקשה מחכה יותר מכמה שניות מוצג פס הסבר (OfflineBanner.jsx) במקום מסך שנראה תקוע
const SLOW_MS = 4000;
let pending = 0;
let slow = false;
let slowTimer;
const listeners = new Set();
const setSlow = (value) => {
  if (slow === value) return;
  slow = value;
  listeners.forEach((l) => l());
};
const started = () => {
  pending += 1;
  if (pending === 1) slowTimer = setTimeout(() => setSlow(true), SLOW_MS);
};
const finished = () => {
  pending = Math.max(0, pending - 1);
  if (pending === 0) {
    clearTimeout(slowTimer);
    setSlow(false);
  }
};
export const subscribeServerSlow = (onChange) => {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
};
export const isServerSlow = () => slow;

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // הטיול שנבחר במכשיר (tripSelection.js). בקשה שכבר מציינת טיול (למשל לפני מעבר לטיול) נשארת כמו שהיא
  const trip = currentTripId();
  if (trip && config.params?.[TRIP_PARAM] === undefined) config.params = { ...config.params, [TRIP_PARAM]: trip };
  started();
  return config;
});

api.interceptors.response.use(
  (response) => {
    finished();
    return response;
  },
  (error) => {
    finished();
    // ההתחברות פגה או בוטלה (למשל אחרי 15 דקות בלי פעילות, או החלפת סיסמה במכשיר אחר): מתנתקים,
    // והאתר מעביר לדף ההתחברות (App.jsx)
    if (error.response?.status === 401 && getToken()) clearSession();
    // הטיול שנבחר במכשיר כבר לא שלו (למשל הוסר ממנו): חוזרים לטיול שהשרת בוחר
    const trip = currentTripId();
    if (error.response?.status === 403 && error.response.data?.code === 'TRIP_ACCESS' && trip
      && error.config?.params?.[TRIP_PARAM] === trip) {
      writeSelection(null);
      if (typeof window !== 'undefined') window.location.reload();
    }
    return Promise.reject(error);
  },
);

// האם השרת באמת עונה. navigator.onLine אומר רק שיש רשת: על Wi-Fi של ספינה בלי חבילת אינטרנט
// הוא true, וגם דף ההתחברות של ה-Wi-Fi עלול לענות במקום השרת. לכן נחשב זמין רק כשבדיקת החיים
// (/api/health, שלא נשמרת בעותק ללא אינטרנט, vite.config.js) מחזירה את התשובה של השרת שלנו.
// שרת רדום ב-Render מתעורר לאט, ואז התשובה היא "לא זמין" וההחלטה פשוט נדחית לבדיקה הבאה
const REACH_TIMEOUT = 10 * 1000;
export const serverReachable = async (fetchImpl = globalThis.fetch) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REACH_TIMEOUT);
  try {
    const res = await fetchImpl(`${API_BASE}/health`, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.ok === true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

// הודעת השגיאה מהשרת, או הודעת ברירת מחדל
export const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;

export default api;
