import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { destinations } from './destinations';
import { features, scheduleDays } from './tripSchedule';

// ימי הטיול למסך "היום" בדף הבית: שלושה ימים ברומא ושמונת ימי ההפלגה.
// הכול מגיע מהטיול (tripSchedule.js): התאריכים, אזורי הזמן ושעות הנמל, ומה שמוצג בכל יום
// (place, kicker, note וכו'). כאן רק הופכים את שם המדריך (guide) לקישור.
// All Aboard: לפי Royal Caribbean, חצי שעה לפני ההפלגה מכל נמל
const GUIDES = {
  rome: { to: '/rome-guide', label: 'למדריך לרומא' },
  ship: { to: '/odyssey', label: 'מה יש על האודיסי' },
};
// יום בלי מדריך משלו מקבל את רשימת המדריכים, כי כל יום מציג קישור למדריך
const guideLink = (key) => GUIDES[key]
  || (destinations[key] ? { to: `/guide/${key}`, label: `למדריך ל${destinations[key].name}` } : { to: '/guides', label: 'למדריכים' });

// מה שמוצג ביום (בלי התאריך והשעות). planMargin: מרווח הביטחון בתוכנית, בדקות לפני שעת החזרה
const CONTENT = ['place', 'emoji', 'country', 'kicker', 'note', 'weather', 'lat', 'lon', 'weatherPlace', 'planMargin', 'planMarginWhy', 'boardByLabel', 'boardVerb'];
const contentOf = (d) => {
  const content = Object.fromEntries(CONTENT.filter((k) => d[k] !== undefined && d[k] !== null).map((k) => [k, d[k]]));
  // המדריכים נכתבו להפלגה שלנו, ובטיול אחר אין קישור למדריך (tripFeatures.js)
  return { ...content, guide: features.main ? guideLink(d.guide) : null };
};

export const dayContent = Object.fromEntries(scheduleDays.map((d) => [d.id, contentOf(d)]));

// כל יום: התאריך והשעות, ומה שמוצג בו. התוכן אחרון, כי ביום guide הוא שם המדריך וכאן הוא הקישור
export const tripDays = scheduleDays.map((d) => ({ ...d, ...dayContent[d.id] }));

// תזכורות All Aboard ליומן בטלפון (calendar.js): אירוע לכל יום עם שעת חזרה לספינה,
// עם התראה שעתיים ושעה לפני. השעות "צפות", כך שהן נכונות בשעון המקומי של כל נמל
export const allAboardEvents = tripDays
  .filter((d) => d.boardBy)
  .map((d) => ({
    id: `all-aboard-${d.date}`,
    title: `⚓ ${d.boardVerb || 'חוזרים'} לספינה עד ${d.boardBy} · ${d.place}`,
    date: d.date,
    time: d.boardBy,
    endTime: d.depart,
    location: d.place,
    description: [`הספינה מפליגה ב-${d.depart} ולא מחכה למי שמאחר.`, d.note].filter(Boolean).join('\n'),
    alarms: [120, 60],
  }));

// שעה מקומית של יום בטיול -> זמן מוחלט (ms)
export const at = (day, time) => Date.parse(`${day.date}T${time}:00${day.tz}`);

const HOUR = 60 * 60 * 1000;

// "+03:00" -> 180 (דקות מ-UTC)
export const tzMinutes = (tz) => {
  const [, sign, h, m] = tz.match(/([+-])(\d{2}):(\d{2})/);
  return (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m));
};

// השעה עכשיו (HH:MM) באזור הזמן של יום בטיול
export const clockAt = (now, tz) => {
  const d = new Date(now + tzMinutes(tz) * 60 * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

// היום בטיול שבו אנחנו נמצאים עכשיו, לפי שעון חצות-עד-חצות של אותו יום.
// בלילה שבו השעון זז שעה אחורה (19.08 ב-‎+03:00 ו-20.08 ב-‎+02:00) נשארת שעה שלא נופלת באף יום
// (23:00–00:00 בשעון של 20.08). היא עדיין שייכת ליום הקודם
export const findTripDay = (now) => {
  let i = tripDays.findIndex((d) => now >= at(d, '00:00') && now < at(d, '00:00') + 24 * HOUR);
  if (i === -1) {
    const started = tripDays.findLastIndex((d) => now >= at(d, '00:00'));
    if (started !== -1 && started < tripDays.length - 1) i = started;
  }
  return i === -1 ? null : { day: tripDays[i], next: tripDays[i + 1] ?? null };
};

// השעון של מסך "היום". מתעדכן כל 20 שניות.
// תצוגה מקדימה: /?day=2027-08-17&time=21:00 מציג את המסך כאילו זה היום והשעה האלה
export const useTripClock = () => {
  const [params] = useSearchParams();
  const previewDay = tripDays.find((d) => d.date === params.get('day'));
  const previewTime = /^\d{2}:\d{2}$/.test(params.get('time') || '') ? params.get('time') : '10:00';
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20 * 1000);
    return () => clearInterval(id);
  }, []);

  return previewDay ? { now: at(previewDay, previewTime), preview: true } : { now, preview: false };
};
