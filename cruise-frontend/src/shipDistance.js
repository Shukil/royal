import { mapPoints } from './mapData';
import { at } from './tripDays';

// "כמה רחוק אני מהספינה": מרחק וכיוון מהמיקום בטלפון (GPS) לנמל, וכמה זמן הליכה זה לעומת הזמן שנשאר.
// הכול מחושב בטלפון, בלי אינטרנט: ה-GPS עובד גם בלי חיבור, ונקודות הנמל נמצאות ב-mapData.js

const EARTH_KM = 6371;
// הליכה רגילה, ותוספת כי הרחובות לא הולכים בקו ישר
const WALK_KMH = 4.5;
const DETOUR = 1.3;
// דקות ביטחון לפני שעת החזרה, כמו בבדיקת התוכנית (planChecks.js). בסנטוריני יותר (planMargin ב-tripDays.js)
const DEFAULT_MARGIN = 45;

const rad = (deg) => (deg * Math.PI) / 180;

// הנמל של יום בטיול (לפי id של היום), או null אם אין לו נקודה במפה
export const pierOf = (day) => (mapPoints[day?.id] || []).find((p) => p.kind === 'port') || null;

// מרחק בקו ישר בקילומטרים (נוסחת haversine)
export const distanceKm = (a, b) => {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
};

// הכיוון מ-a ל-b במעלות (0 = צפון, 90 = מזרח)
export const bearing = (a, b) => {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

const DIRECTIONS = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];
export const directionName = (deg) => DIRECTIONS[Math.round(deg / 45) % 8];

// "850 מ׳" או "2.4 ק״מ"
export const formatDistance = (km) => (km < 1 ? `${Math.max(10, Math.round((km * 1000) / 10) * 10)} מ׳` : `${km.toFixed(1)} ק״מ`);

// דקות הליכה משוערות
export const walkMinutes = (km) => Math.max(1, Math.round(((km * DETOUR) / WALK_KMH) * 60));

// "1:05 שעות" או "40 דקות"
export const formatMinutes = (m) => (m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} שעות` : `${m} דקות`);

// מה המצב: here (כבר ליד הנמל), ok (יש זמן), tight (כדאי לצאת עכשיו), late (ברגל לא מגיעים בזמן).
// הכול לעומת שעת החזרה פחות מרווח הביטחון של אותו יום
export const shipDistance = ({ day, position, now }) => {
  const pier = pierOf(day);
  if (!pier || !day.boardBy || !position) return null;
  const km = distanceKm(position, pier);
  const walk = walkMinutes(km);
  const left = Math.floor((at(day, day.boardBy) - now) / 60000);
  const margin = day.planMargin || DEFAULT_MARGIN;
  const spare = left - margin - walk;
  let status = 'ok';
  if (km < 0.3) status = 'here';
  else if (left - walk <= 0) status = 'late';
  else if (spare <= 15) status = 'tight';
  return {
    pier,
    km,
    walk,
    left,
    margin,
    status,
    direction: directionName(bearing(position, pier)),
  };
};
