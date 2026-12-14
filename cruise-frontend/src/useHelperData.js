import { useCallback, useEffect, useRef, useState } from 'react';
import api from './api';
import { getToken } from './session';
import { portDayDate } from './tripHelper';
import { tripDays } from './tripDays';
import { hasPoint, loadTripForecast } from './tripForecast';
import { holidayGroups, loadTripHolidays } from './holidays';
import { features } from './tripSchedule';

// הנתונים מהשרת לתשובות של "שאלות מהירות". כל מקור נטען רק כשנשאלת שאלה שצריכה אותו,
// ונטען שוב כששואלים אחרי יותר מדקה (למשל מי כבר חזר לספינה)
// השרת מחזיר רק את מה שמותר למשתמש המחובר לראות (הלו״ז שלו, החדר שלו, המשפחה שלו)
const SOURCES = {
  events: () => api.get('/events').then((res) => res.data.events),
  shipClock: () => api.get('/ship-clock').then((res) => res.data.days),
  plan: () => api.get('/plan').then((res) => res.data),
  tasks: () => api.get('/tasks').then((res) => res.data),
  checklist: () => api.get('/personal-checklist').then((res) => res.data),
  cabinTasks: ({ user }) => api.get(`/cabin-tasks/${user.cabinNumber}`).then((res) => res.data),
  portDay: ({ now }) => api.get(`/port-day/${portDayDate(now)}`).then((res) => res.data),
  // הפרטים שמנהלים מילאו בדף "פרטים לצ׳אט" (routes/helper.js): הכלליים, החדר שלי והמשפחה שלי
  helperInfo: () => api.get('/helper/info').then((res) => res.data),
  // התחזית מ-Open-Meteo לימים שיש להם מקום (לא מהשרת שלנו)
  forecast: ({ now }) => loadTripForecast(tripDays, now),
  // החגים הלאומיים במדינות של הטיול, מ-Nager.Date (נשמרים במכשיר)
  holidays: () => loadTripHolidays(tripDays),
};

// מתי אין מה לטעון (התשובה מטפלת בזה בעצמה)
const skip = {
  cabinTasks: ({ user }) => !user?.cabinNumber,
  portDay: ({ now }) => !portDayDate(now),
  // בהפלגה שלנו מזג האוויר מגיע מהמדריכים, ובטיול בלי מקומות אין מה לטעון
  forecast: () => features.main || !tripDays.some(hasPoint),
  // טיול בלי מדינות (לא נבחרו ערים)
  holidays: () => !holidayGroups(tripDays).length,
};

const FRESH = 60 * 1000;

const useHelperData = (user, now) => {
  const [data, setData] = useState({});
  const asked = useRef(new Map());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // נקודת המפגש תלויה בתאריך, אז נטענת שוב כשהיום מתחלף
  const portDate = portDayDate(now);

  const load = useCallback((keys) => {
    if (!getToken()) return;
    const ctx = { user, now };
    keys.forEach((key) => {
      const id = key === 'portDay' ? `portDay:${portDate}` : key;
      if (skip[key]?.(ctx) || Date.now() - (asked.current.get(id) ?? -FRESH) < FRESH) return;
      asked.current.set(id, Date.now());
      // מה שכבר נטען נשאר על המסך עד שהעדכון מגיע
      setData((d) => (d[key]?.status === 'ready' ? d : { ...d, [key]: { status: 'loading', value: null } }));
      SOURCES[key](ctx)
        .then((value) => alive.current && setData((d) => ({ ...d, [key]: { status: 'ready', value } })))
        .catch(() => {
          asked.current.delete(id);
          if (alive.current) setData((d) => (d[key]?.status === 'ready' ? d : { ...d, [key]: { status: 'error', value: null } }));
        });
    });
  }, [user, now, portDate]);

  return { data, load };
};

export default useHelperData;
