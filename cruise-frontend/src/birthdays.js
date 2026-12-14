import { useEffect, useState } from 'react';
import api from './api';
import { getToken } from './session';
import { scopedKey } from './tripSelection';

// ימי הולדת בטיול (routes/birthdays.js): מי חוגג באיזה יום. נשמר במכשיר לכל טיול, כדי שיופיע גם בלי חיבור
const KEY = 'royal-birthdays';

const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);

// { 'YYYY-MM-DD': ['נועה', ...] }
export const byDay = (list) => {
  const map = {};
  for (const b of list || []) (map[b.date] ??= []).push(b.firstName || b.name);
  return map;
};

// "נועה", "נועה ודן", "נועה, דן ויעל"
export const namesText = (names) => {
  if (!names?.length) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} ו${names.at(-1)}`;
};

// השורה במסך "היום" ובתוכנית
export const birthdayLine = (names, when = 'היום') =>
  names?.length ? `🎂 ${when} יום ההולדת של ${namesText(names)}. מזל טוב!` : '';

// "08-17" -> { day: '17', month: '08' }, ובחזרה
export const splitBirthday = (value) => {
  const m = /^(\d{2})-(\d{2})$/.exec(value || '');
  return m ? { month: m[1], day: m[2] } : { month: '', day: '' };
};
export const joinBirthday = (day, month) => (day && month ? `${month}-${day}` : '');

// כמה ימים יש בחודש (פברואר: 29, כדי שאפשר יהיה לבחור 29.02)
export const daysInMonth = (month) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(month) - 1] || 31;

const readCached = () => {
  try {
    return JSON.parse(storage()?.getItem(scopedKey(KEY)) || 'null');
  } catch {
    return null;
  }
};

let promise = null;
const loadOnce = () => {
  promise ??= api.get('/birthdays').then((res) => {
    const map = byDay(res.data.birthdays);
    try {
      storage()?.setItem(scopedKey(KEY), JSON.stringify(map));
    } catch {
      // אין מקום במכשיר: ממשיכים בלי לשמור
    }
    return map;
  }).catch((err) => {
    promise = null;
    throw err;
  });
  return promise;
};

// אחרי שמירה בפרופיל: הטעינה הבאה מביאה את הרשימה החדשה
export const forgetBirthdays = () => {
  promise = null;
};

export const useTripBirthdays = () => {
  const [map, setMap] = useState(() => (getToken() ? readCached() || {} : {}));
  useEffect(() => {
    if (!getToken()) return undefined;
    let alive = true;
    loadOnce().then((m) => alive && setMap(m)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return map;
};
