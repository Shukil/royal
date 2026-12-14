import { useEffect, useState } from 'react';
import { tripDays } from './tripDays';

// חגים לאומיים בימי הטיול, מ-Nager.Date (חינם, בלי מפתח ובלי בינה מלאכותית): לכל מדינה ושנה שיש בטיול.
// המדינה של כל יום: country בלוח הטיול (בהפלגה שלנו), או מהעיר שמנהלי האתר בחרו לתחזית בדף "טיולים".
// נשמר במכשיר (localStorage), כך שהחגים מופיעים גם בלי אינטרנט. חגים אזוריים (רק בחלק מהמדינה) לא נכללים.
// מוצג במסך "היום" (HolidayNotice.jsx), בתוכנית הטיול ובצ׳אט (tripHelper.js)
const KEY = 'royal-holidays:v1';
const FRESH = 30 * 24 * 60 * 60 * 1000; // חגים לא משתנים, אז בודקים שוב פעם בחודש

export const holidaysUrl = (year, country) =>
  `https://date.nager.at/api/v3/PublicHolidays/${year}/${String(country).toUpperCase()}`;

// השמות שמגיעים באנגלית, בעברית. חג שאין לו כאן שם מוצג בשם המקומי
const HEBREW = {
  "New Year's Day": 'ראש השנה האזרחית',
  Epiphany: 'חג ההתגלות',
  'Good Friday': 'יום שישי הטוב (לפני הפסחא)',
  'Easter Sunday': 'פסחא',
  'Easter Monday': 'יום שני של הפסחא',
  'Orthodox Easter': 'פסחא האורתודוקסית',
  'Orthodox Easter Monday': 'יום שני של הפסחא האורתודוקסית',
  'Labour Day': 'יום הפועלים',
  'Labor Day': 'יום הפועלים',
  'Ascension Day': 'חג העלייה',
  'Whit Monday': 'יום שני של חג השבועות הנוצרי',
  'Corpus Christi': 'חג גוף ישו',
  'Assumption Day': 'חג עליית מריה',
  'Assumption of Mary': 'חג עליית מריה',
  'All Saints Day': 'יום כל הקדושים',
  "All Saints' Day": 'יום כל הקדושים',
  'Christmas Day': 'חג המולד',
  "St. Stephen's Day": 'יום סטפנוס הקדוש (אחרי חג המולד)',
  'Boxing Day': 'היום שאחרי חג המולד',
  'National Day': 'היום הלאומי',
  'Independence Day': 'יום העצמאות',
};

export const hebrewName = (name) => HEBREW[name] || null;

// "חג עליית מריה (Ferragosto)", ובלי שם בעברית: השם המקומי
export const holidayLabel = (h) => {
  const he = hebrewName(h.name);
  const local = h.local || h.name;
  return he ? `${he} (${local})` : local;
};

// "באיטליה"
export const countryName = (code) => {
  try {
    return new Intl.DisplayNames(['he'], { type: 'region' }).of(String(code).toUpperCase()) || String(code).toUpperCase();
  } catch {
    return String(code).toUpperCase();
  }
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// רק חגים ציבוריים בכל המדינה
export const parseHolidays = (list) => (Array.isArray(list) ? list : [])
  .filter((h) => h && DATE.test(h.date) && h.global !== false && (!Array.isArray(h.types) || h.types.includes('Public')))
  .map((h) => ({ date: h.date, name: String(h.name || ''), local: String(h.localName || '') }));

const hasCountry = (d) => typeof d?.country === 'string' && /^[a-z]{2}$/i.test(d.country) && !d.sea;

// מדינה ושנה לכל בקשה: [{ country: 'it', year: '2027' }]
export const holidayGroups = (days) => {
  const seen = new Map();
  for (const d of days) {
    if (!hasCountry(d)) continue;
    const country = d.country.toLowerCase();
    const year = d.date.slice(0, 4);
    seen.set(`${country}:${year}`, { country, year });
  }
  return [...seen.values()];
};

// החגים של כל יום בטיול, לפי המדינה של אותו יום: { 'YYYY-MM-DD': [{ name, local, country }] }
export const holidaysByDay = (days, lists) => {
  const out = {};
  for (const d of days) {
    if (!hasCountry(d)) continue;
    const country = d.country.toLowerCase();
    const list = lists[`${country}:${d.date.slice(0, 4)}`] || [];
    const found = list.filter((h) => h.date === d.date).map((h) => ({ ...h, country }));
    if (found.length) out[d.date] = found;
  }
  return out;
};

const storage = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const readCache = (store, id) => {
  try {
    const v = JSON.parse(store?.getItem(`${KEY}:${id}`) || 'null');
    return v && Array.isArray(v.list) ? v : null;
  } catch {
    return null;
  }
};

const writeCache = (store, id, list, now) => {
  try {
    store?.setItem(`${KEY}:${id}`, JSON.stringify({ at: now, list }));
  } catch {
    // אין מקום במכשיר: נטען שוב בפעם הבאה
  }
};

// מה שכבר שמור במכשיר, בלי לפנות לאינטרנט
export const cachedTripHolidays = (days = tripDays, store = storage()) => {
  const lists = {};
  for (const g of holidayGroups(days)) {
    const c = readCache(store, `${g.country}:${g.year}`);
    if (c) lists[`${g.country}:${g.year}`] = c.list;
  }
  return holidaysByDay(days, lists);
};

// טוען את מה שחסר או ישן. מדינה שלא נטענה (בלי אינטרנט) נשארת עם מה ששמור.
// נכשל רק כשלא נטען שום דבר ואין כלום שמור
export const loadTripHolidays = async (days = tripDays, { fetchImpl = fetch, store = storage(), now = Date.now() } = {}) => {
  const lists = {};
  let failed = 0;
  const groups = holidayGroups(days);
  await Promise.all(groups.map(async ({ country, year }) => {
    const id = `${country}:${year}`;
    const cached = readCache(store, id);
    if (cached && now - cached.at < FRESH) {
      lists[id] = cached.list;
      return;
    }
    try {
      const res = await fetchImpl(holidaysUrl(year, country));
      // 204/404: אין נתונים למדינה הזו
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      const list = res.ok && res.status !== 204 ? parseHolidays(await res.json()) : [];
      lists[id] = list;
      writeCache(store, id, list, now);
    } catch {
      if (cached) lists[id] = cached.list;
      else failed += 1;
    }
  }));
  if (groups.length && failed === groups.length) throw new Error('holidays-unavailable');
  return holidaysByDay(days, lists);
};

// בקשה אחת לכל טעינת האתר
let promise = null;
const loadOnce = () => {
  promise ??= loadTripHolidays().catch((err) => {
    promise = null;
    throw err;
  });
  return promise;
};

export const useTripHolidays = () => {
  const [map, setMap] = useState(() => cachedTripHolidays());
  useEffect(() => {
    if (!holidayGroups(tripDays).length) return undefined;
    let alive = true;
    loadOnce().then((m) => alive && setMap(m)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return map;
};
