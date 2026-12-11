import { mapPoints } from './mapData';
import { photos } from './photos';
import { planDays } from './planChecks';
import { thumb } from './thumb';
import { scheduleDays } from './tripSchedule';

// מה הכפתור "להתכונן להפלגה" שומר (offlinePrep.js). כאן רק חישובים, בלי רשת, כדי שאפשר לבדוק אותם
// (offlinePlan.test.js)

const TILE_URL = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const TILE = 256;

// ===== אריחי מפה =====
// מספר האריח (x, y) שבו נמצאת נקודה בזום z (הנוסחה של OpenStreetMap)
export const tileXY = (lat, lon, z) => {
  const n = 2 ** z;
  const rad = (lat * Math.PI) / 180;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { x: Math.min(Math.max(x, 0), n - 1), y: Math.min(Math.max(y, 0), n - 1) };
};

// מיקום בפיקסלים בעולם בזום z (כמו Leaflet)
const worldPx = (lat, lon, z) => {
  const size = TILE * 2 ** z;
  const rad = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * size,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * size,
  };
};

const boundsOf = (points) => ({
  south: Math.min(...points.map((p) => p.lat)),
  north: Math.max(...points.map((p) => p.lat)),
  west: Math.min(...points.map((p) => p.lon)),
  east: Math.max(...points.map((p) => p.lon)),
});

// הזום שבו המפה נפתחת: הגדול ביותר שבו כל הנקודות נכנסות (fitBounds ב-GuideMap.jsx, עם שוליים של 30)
export const fitZoom = (points, { width, height, padding = 30, maxZoom = 18 }) => {
  const b = boundsOf(points);
  for (let z = maxZoom; z > 0; z -= 1) {
    const nw = worldPx(b.north, b.west, z);
    const se = worldPx(b.south, b.east, z);
    if (se.x - nw.x <= width - 2 * padding && se.y - nw.y <= height - 2 * padding) return z;
  }
  return 1;
};

// כל האריחים במלבן (בפיקסלים של העולם) בזום z
const tilesInRect = (z, left, top, right, bottom) => {
  const n = 2 ** z;
  const out = [];
  const x0 = Math.max(0, Math.floor(left / TILE));
  const x1 = Math.min(n - 1, Math.floor(right / TILE));
  const y0 = Math.max(0, Math.floor(top / TILE));
  const y1 = Math.min(n - 1, Math.floor(bottom / TILE));
  for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) out.push(TILE_URL(z, x, y));
  return out;
};

// האריחים של מפה אחת: כל מה שרואים כשהמפה נפתחת, ועוד עד שתי רמות זום פנימה סביב הנקודות.
// מוגבל ל-maxTiles לכל מפה, כדי לא להוריד הרבה (וכדי לעמוד במדיניות השימוש של OpenStreetMap)
export const guideTiles = (points, { width, height, extraZooms = 2, maxTiles = 80 }) => {
  if (!points?.length) return [];
  const z0 = fitZoom(points, { width, height });
  const b = boundsOf(points);

  // הזום הפותח: כל המסך סביב מרכז הנקודות
  const nw = worldPx(b.north, b.west, z0);
  const se = worldPx(b.south, b.east, z0);
  const cx = (nw.x + se.x) / 2;
  const cy = (nw.y + se.y) / 2;
  const urls = tilesInRect(z0, cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2);

  // זום פנימה: רק סביב הנקודות עצמן, וכל עוד לא עוברים את המגבלה
  for (let z = z0 + 1; z <= Math.min(z0 + extraZooms, 18); z += 1) {
    const a = worldPx(b.north, b.west, z);
    const c = worldPx(b.south, b.east, z);
    const more = tilesInRect(z, a.x - TILE / 2, a.y - TILE / 2, c.x + TILE / 2, c.y + TILE / 2);
    if (urls.length + more.length > maxTiles) break;
    urls.push(...more);
  }
  return urls.slice(0, maxTiles);
};

// גודל המפה במדריך במסך הזה (styles/guide-map.css: גובה בין 280 ל-460, 55% מגובה המסך)
export const mapSize = (viewportWidth, viewportHeight) => ({
  width: Math.max(280, Math.min(viewportWidth - 32, 868)),
  height: Math.round(Math.min(Math.max(viewportHeight * 0.55, 280), 460)),
});

export const allTiles = (size) => [...new Set(Object.values(mapPoints).flatMap((points) => guideTiles(points, size)))];

// ===== תמונות =====
// כל תמונה ב-photos.js, בשני הגדלים שהאתר מציג (960, ו-500 לכרטיסיות ולרקעים)
export const photoUrls = (tree = photos) => {
  const out = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      if (typeof node.src === 'string') {
        out.add(node.src);
        out.add(thumb(node.src, 500));
      } else Object.values(node).forEach(walk);
    }
  };
  walk(tree);
  return [...out];
};

// ===== נתונים מהשרת =====
// הכתובות שהדפים קוראים (כל אחת בדיוק כמו בדף שלה), לפי המשתמש והאירועים שלו
export const apiPaths = ({ user, events = [] }) => {
  const paths = [
    '/events',
    '/events/people',
    '/plan',
    '/tasks',
    '/personal-checklist',
    '/ship-clock',
    '/announcements',
    // הפרטים שמנהלים מילאו (חירום בספינה, תחנת ההתכנסות, טלפוני המשפחה): לצ׳אט ולדף לגיבוי בהדפסה
    '/helper/info',
    ...planDays.map((d) => `/plan/${d.date}`),
    ...scheduleDays.filter((d) => d.boardBy).map((d) => `/port-day/${d.date}`),
    ...events.map((e) => e.id).filter(Boolean).map((id) => `/events/${id}`),
  ];
  if (user?.cabinNumber) paths.push(`/cabin-tasks/${user.cabinNumber}`);
  return [...new Set(paths)];
};

// האם ההכנה הצליחה: כל הנתונים מהשרת (בלעדיהם הלו״ז והצ׳ק ליסטים חסרים). מפות ותמונות הן תוספת
export const prepSummary = (r) => {
  if (!r) return 'none';
  if (!r.api || r.api.ok < r.api.total) return 'partial';
  const extrasMissing = (r.maps && r.maps.ok < r.maps.total) || (r.photos && r.photos.ok < r.photos.total);
  return extrasMissing ? 'mostly' : 'full';
};
