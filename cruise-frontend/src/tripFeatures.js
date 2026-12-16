// אילו חלקים של האתר שייכים לטיול שמוצג. האתר נבנה סביב ההפלגה שלנו, ורוב הדפים עובדים בכל טיול
// (לו״ז, תוכנית, משימות, סקרים, יומן, קניות). שני סוגים של חלקים לא:
// - cruise: מה שצריך ספינה (שעון הספינה, שעות הנמל והמילים "הפלגה" ו"ספינה"). רק בטיול מסוג הפלגה.
// - main: דפים שנכתבו להפלגה שלנו עצמה (האודיסי, רומא, מדריכי היעדים, המסלול ודף הבית עם הסצנות).
//   בכל טיול אחר, גם בהפלגה אחרת, הם היו מציגים את התוכן של ההפלגה שלנו, ולכן הם מוסתרים.
// ובנוסף, חלקים שמנהל הטיול כיבה בטיול הזה (off, מפתחות מ-utils/tripSections.json), למשל בלי יומן או בלי קניות.
// בלי React ובלי דפדפן, כדי שאפשר יהיה לבדוק (tripFeatures.test.js)
import SECTIONS from '../../utils/tripSections.json';

export { SECTIONS };

export const KIND_LABELS = { cruise: 'הפלגה', flight: 'טיסה', land: 'טיול בארץ' };

// mainSlug: המזהה של ההפלגה שלנו (utils/tripSchedule.json). טיול בלי slug הוא העותק שנבנה עם האתר
export const featuresFor = (trip, mainSlug) => {
  const kind = KIND_LABELS[trip?.kind] ? trip.kind : 'cruise';
  const cruise = kind === 'cruise';
  const keys = new Set(SECTIONS.map((x) => x.key));
  const off = Array.isArray(trip?.off) ? trip.off.filter((k) => keys.has(k)) : [];
  return { kind, cruise, main: cruise && (trip?.slug || mainSlug) === mainSlug, off };
};

// דפים שנכתבו להפלגה שלנו (גם כל מה שמתחתיהם, למשל /guide/santorini)
export const MAIN_CRUISE_PATHS = ['/odyssey', '/rome-guide', '/guides', '/guide', '/itinerary'];

const under = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

// הכתובות של החלקים שכבויים בטיול
const offPaths = (features) => SECTIONS.filter((x) => features.off?.includes(x.key)).flatMap((x) => x.paths);

export const pathAllowed = (pathname, features) =>
  (features.main || !MAIN_CRUISE_PATHS.some((p) => under(pathname, p)))
  && !offPaths(features).some((p) => under(pathname, p));

// "הפלגה" או "טיול", לטקסטים שמתאימים לכל סוג
export const tripWord = (features) => (features.cruise ? 'הפלגה' : 'טיול');

// "אוגוסט 2027" מהיום הראשון של הטיול
export const monthLabel = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
