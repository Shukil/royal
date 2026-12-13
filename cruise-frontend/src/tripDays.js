import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { destinations } from './destinations';
import { scheduleDays } from './tripSchedule';

// ימי הטיול למסך "היום" בדף הבית: שלושה ימים ברומא ושמונת ימי ההפלגה.
// התאריכים, אזורי הזמן ושעות הנמל מגיעים מהלוח של השרת (tripSchedule.js). כאן רק מה שמוצג בכל יום, לפי id.
// All Aboard: לפי Royal Caribbean, חצי שעה לפני ההפלגה מכל נמל
const guide = (id) => ({ to: `/guide/${id}`, label: `למדריך ל${destinations[id].name}` });
const ROME_GUIDE = { to: '/rome-guide', label: 'למדריך לרומא' };

export const dayContent = {
  'rome-1': {
    place: 'רומא', emoji: '🏛️', country: 'it',
    kicker: 'נוחתים ברומא',
    note: 'יום הטיסה. בלו״ז מופיעות שעות הנחיתה של כל משפחה.',
    guide: ROME_GUIDE, weather: 'rome',
  },
  'rome-2': {
    place: 'רומא', emoji: '🏛️', country: 'it',
    kicker: 'יום בעיר הנצחית',
    guide: ROME_GUIDE, weather: 'rome',
  },
  'rome-3': {
    place: 'רומא', emoji: '🏛️', country: 'it',
    kicker: 'יום אחרון ברומא',
    note: 'מחר עולים לספינה. כדאי לארוז הערב ולהכין בתיק היד בגד ים, תרופות ומסמכים.',
    guide: ROME_GUIDE, weather: 'rome',
  },
  embark: {
    place: 'רומא (צ׳יוויטווקיה)', emoji: '🚢', country: 'it',
    kicker: 'יום 1 בהפלגה · עולים לספינה',
    boardByLabel: 'לסגירת הצ׳ק-אין', boardVerb: 'עולים',
    note: 'הצ׳ק-אין בנמל נסגר כשעה וחצי לפני ההפלגה, אז כדאי להגיע בצהריים. מזוודות גדולות מוסרים לסבלים במסוף.',
    guide: ROME_GUIDE, weather: 'rome',
  },
  'sea-1': {
    place: 'יום בים', emoji: '🌊',
    kicker: 'יום 2 בהפלגה',
    note: 'יום להכיר את הספינה: FlowRider, RipCord, בריכות וספא. את התוכנייה היומית (Cruise Compass) מוצאים באפליקציה של Royal Caribbean.',
    guide: { to: '/odyssey', label: 'מה יש על האודיסי' },
  },
  santorini: {
    place: 'סנטוריני', emoji: destinations.santorini.emoji, country: 'gr',
    kicker: 'יום 3 בהפלגה · עגינה בסירות',
    // מרווח הביטחון בתוכנית (דקות לפני שעת החזרה): התור לרכבל למטה והסירות לוקחים זמן
    planMargin: 90, planMarginWhy: 'התור לרכבל למטה והסירות',
    note: 'יורדים בסירות (Tender) עם כרטיס תור שמחלקים בבוקר. בערב התור לרכבל למטה ארוך, והסירה האחרונה יוצאת כחצי שעה לפני ההפלגה.',
    guide: guide('santorini'), weather: 'santorini',
  },
  kusadasi: {
    place: 'קושאדסי (אפסוס)', emoji: destinations.kusadasi.emoji, country: 'tr',
    kicker: 'יום 4 בהפלגה',
    note: 'הספינה קושרת צמוד למרכז העיר. המטבע לירה טורקית, ולאפסוס כדאי לצאת מוקדם לפני החום.',
    guide: guide('kusadasi'), weather: 'kusadasi',
  },
  mykonos: {
    place: 'מיקונוס', emoji: destinations.mykonos.emoji, country: 'gr',
    kicker: 'יום 5 בהפלגה',
    note: 'הספינה קושרת בדרך כלל בנמל החדש בטורלוס, כ-2–3 ק״מ מהעיר. לחורה מגיעים ב-Sea Bus (בתשלום), בשאטל או במונית.',
    guide: guide('mykonos'), weather: 'mykonos',
  },
  'sea-2': {
    place: 'יום בים', emoji: '🌊',
    kicker: 'יום 6 בהפלגה',
    note: 'יום בים אחרון לפני נאפולי. כדאי להזמין מראש מקום במופעים ובמסעדות של הימים האחרונים.',
    guide: { to: '/odyssey', label: 'מה יש על האודיסי' },
  },
  naples: {
    place: 'נאפולי / קאפרי', emoji: destinations.naples.emoji, country: 'it',
    kicker: 'יום 7 בהפלגה · הערב אורזים',
    note: 'הערב מוציאים את המזוודות הגדולות מחוץ לחדר לפי ההנחיות של הספינה. בתיק היד משאירים בגדים למחר ומסמכים.',
    guide: guide('naples'), weather: 'naples',
  },
  disembark: {
    place: 'רומא (צ׳יוויטווקיה)', emoji: '🏁', country: 'it',
    kicker: 'יום 8 · יורדים מהספינה',
    note: 'מפנים את החדר בבוקר. הירידה מהספינה לפי שעות שמקבלים בערב הקודם.',
    guide: ROME_GUIDE, weather: 'rome',
  },
};

// כל יום: התאריך והשעות מהלוח, ומה שמוצג בו מ-dayContent. יום בלוח בלי תוכן הוא שגיאה (נבדק ב-tripDays.test.js).
// התוכן אחרון, כי בלוח guide הוא רק שם המדריך, וכאן הוא הקישור עצמו (התוכן לא כותב תאריכים או שעות, וזה נבדק)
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
