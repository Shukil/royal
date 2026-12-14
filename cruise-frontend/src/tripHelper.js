import { at, clockAt, findTripDay, tripDays, tzMinutes } from './tripDays';
import { embarkDay, features, firstDay, lastDay, shortDate, trip as shownTrip } from './tripSchedule';
import { lineText, tripEmergency } from './tripEmergency';
import { formatDay } from './eventTypes';
import { deckOf, findCabin } from './cabins';
import { destinations } from './destinations';
import { describeWeather, weather } from './weatherData';
import { sunsetForDay } from './sunset';
import { FORECAST_DAYS, hasPoint, inForecastRange } from './tripForecast';
import { countryName, holidayLabel } from './holidays';
import { languages } from './phrases';
import { checkItem } from './planChecks';
import {
  GREECE_POLICE, MFA_SITUATION_ROOM, SHIP_FROM_HOME, SHIP_NAME, SOS_NUMBER, missionFor, missions,
} from './emergencyData';

// "שאלות מהירות": כפתורים לשאלות הנפוצות בטיול. התשובות נבנות מהנתונים שכבר יש באתר: לוח הטיול,
// המדריכים ומספרי החירום, ומהשרת: הלו״ז, התוכנית, המשימות, הצ׳ק ליסטים, שעון הספינה ונקודת המפגש.
// אין כאן בינה מלאכותית ושום דבר לא נשלח החוצה. מהפרטים האישיים מוצגים רק אלה של המשתמש המחובר,
// של החדר שלו ושל המשפחה שלו. כל תשובה היא { title, lines, link }.
// מספר טלפון לא נכתב כאן: כולם מגיעים מ-emergencyData.js, שם כתוב מאיפה כל אחד נבדק,
// או מהפרטים שמנהלים מילאו בדף "פרטים לצ׳אט" (helperInfo מהשרת). כשפרט כזה חסר, התשובה אומרת איפה למצוא אותו.
//
// needs: מה צריך לטעון מהשרת בשביל התשובה (TripHelper.jsx טוען רק כשלוחצים על השאלה):
// events, shipClock, portDay (נקודת המפגש ומי חזר לספינה, ביום נמל), plan, tasks, checklist, cabinTasks,
// helperInfo (מספר החירום של הספינה, סוכני הנמל, תחנת ההתכנסות של החדר, והביטוח והטלפונים של המשפחה)
// forecast: התחזית לימים שמנהלי האתר בחרו להם מקום בדף "טיולים" (tripForecast.js), בכל טיול שאינו ההפלגה שלנו.
// holidays: החגים הלאומיים בימי הטיול, לפי המדינה של כל יום (holidays.js, מ-Nager.Date).
// only: cruise = רק בהפלגה (שעות החזרה לספינה, נקודת המפגש), main = רק בהפלגה שלנו (המדריכים, שעון הספינה
// והמידע של Royal Caribbean שכתוב באתר). בכל טיול אחר השאלות האלה לא מוצגות ולא מזוהות בצ׳אט
const ALL_GROUPS = [
  {
    id: 'time',
    title: 'היום והשעון',
    questions: [
      { id: 'today', emoji: '📍', label: 'מה היום?', needs: ['events'] },
      { id: 'tomorrow', emoji: '🗓️', label: 'מה מחר?', needs: ['events'] },
      { id: 'countdown', emoji: '⏳', label: 'כמה זמן לטיול?', needs: ['events'] },
      { id: 'shipClock', emoji: '🕐', label: 'מה השעה בספינה?', needs: ['shipClock'], only: 'cruise' },
      { id: 'clockChanges', emoji: '🔁', label: 'מתי מזיזים את השעון?', needs: [], only: 'main' },
      { id: 'weather', emoji: '☀️', label: 'איזה מזג אוויר צפוי?', needs: ['forecast'] },
      { id: 'holidays', emoji: '🎌', label: 'יש חג בימי הטיול?', needs: ['holidays'] },
    ],
  },
  {
    id: 'port',
    title: 'הספינה והנמל',
    questions: [
      { id: 'boardBy', emoji: '⚓', label: 'מתי חוזרים לספינה?', needs: ['shipClock'], only: 'cruise' },
      { id: 'meeting', emoji: '📌', label: 'איפה נקודת המפגש?', needs: ['portDay'], only: 'cruise' },
      { id: 'aboard', emoji: '🚢', label: 'מי מהמשפחה כבר בספינה?', needs: ['portDay'], only: 'cruise' },
      { id: 'getOff', emoji: '🚶', label: 'איך יוצאים מהנמל לעיר?', needs: [], only: 'main' },
      { id: 'sights', emoji: '🗺️', label: 'מה כדאי לעשות כאן?', needs: [], only: 'main' },
      { id: 'money', emoji: '💶', label: 'איזה מטבע כאן?', needs: [], only: 'main' },
      { id: 'phrases', emoji: '💬', label: 'איך אומרים תודה?', needs: [], only: 'main' },
    ],
  },
  {
    id: 'mine',
    title: 'שלי',
    questions: [
      { id: 'nextEvent', emoji: '📅', label: 'מה הבא בלו״ז שלי?', needs: ['events'] },
      { id: 'myDay', emoji: '📋', label: 'מה בלו״ז שלי היום?', needs: ['events'] },
      { id: 'plan', emoji: '🧭', label: 'מה בתוכנית של היום?', needs: ['plan'] },
      { id: 'tasks', emoji: '✅', label: 'אילו משימות פתוחות?', needs: ['tasks'] },
      { id: 'packing', emoji: '🎒', label: 'מה עוד חסר בצ׳ק ליסט שלי?', needs: ['checklist'] },
      { id: 'cabinTasks', emoji: '🛎️', label: 'מה פתוח בצ׳ק ליסט החדר?', needs: ['cabinTasks'] },
      { id: 'flight', emoji: '✈️', label: 'מתי הטיסה שלנו?', needs: ['events'] },
      { id: 'cabin', emoji: '🛏️', label: 'איפה החדר שלי?', needs: [] },
      { id: 'familyPhones', emoji: '📇', label: 'טלפונים של המשפחה', needs: ['helperInfo'] },
    ],
  },
  {
    id: 'sos',
    title: 'חירום',
    questions: [
      { id: 'sos', emoji: '🆘', label: 'מספרי חירום כאן', needs: ['helperInfo'] },
      { id: 'muster', emoji: '🦺', label: 'איפה תחנת ההתכנסות שלי?', needs: ['helperInfo'], only: 'main' },
      { id: 'missedShip', emoji: '⏰', label: 'מה עושים אם מאחרים לספינה?', needs: ['helperInfo'], only: 'main' },
      { id: 'lost', emoji: '🔎', label: 'מה עושים אם מישהו הלך לאיבוד?', needs: ['portDay'] },
      { id: 'passport', emoji: '🛂', label: 'הדרכון אבד או נגנב', needs: [] },
      { id: 'medical', emoji: '🩺', label: 'בעיה רפואית', needs: ['helperInfo'] },
      { id: 'callShip', emoji: '☎️', label: 'איך מתקשרים לספינה מהבית?', needs: [], only: 'main' },
      { id: 'beforeAshore', emoji: '🎫', label: 'מה לקחת כשיורדים לחוף?', needs: ['helperInfo'], only: 'main' },
    ],
  },
];

export const questionFits = (q, f) => !q.only || (q.only === 'cruise' ? Boolean(f.cruise) : Boolean(f.main));
export const groupsFor = (f) => ALL_GROUPS
  .map((g) => ({ ...g, questions: g.questions.filter((q) => questionFits(q, f)) }))
  .filter((g) => g.questions.length);

// השאלות של הטיול שמוצג באתר (מעבר לטיול אחר פותח את האתר מחדש, tripSwitch.js)
export const GROUPS = groupsFor(features);
export const QUESTIONS = GROUPS.flatMap((g) => g.questions);

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// אירועים בלו״ז שלא נופלים על יום בטיול (למשל מפגש לפני הטיסה) הם בשעון ישראל, שבקיץ הוא ‎+03:00
const ISRAEL_SUMMER = '+03:00';
const COUNTRY_NAMES = { it: 'איטליה', gr: 'יוון', tr: 'טורקיה' };
const COUNTRY_LANGUAGE = { it: 'it', gr: 'el', tr: 'tr' };
const COUNTRY_CURRENCY = { it: 'EUR', gr: 'EUR', tr: 'TRY' };
const CURRENCIES = { EUR: 'אירו (€)', TRY: 'לירה טורקית (₺)', USD: 'דולר ($)' };
// המשפטים מ-phrases.js שמוצגים בתשובה (השאר במדריך)
const PHRASES = ['שלום', 'בוקר טוב / שלום', 'תודה', 'סליחה', 'לא, תודה', 'כמה זה עולה?', 'את החשבון, בבקשה', 'איפה השירותים?', 'עזרה!', 'הצילו! / עזרה!'];

const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const plusMinutes = (t, minutes) => {
  const total = (((toMinutes(t) + minutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
const hoursText = (h) => (Math.abs(h) === 1 ? 'שעה' : Math.abs(h) === 2 ? 'שעתיים' : `${Math.abs(h)} שעות`);
const shiftText = (h) => `${hoursText(h)} ${h > 0 ? 'קדימה' : 'אחורה'}`;
const listOf = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ו${names.at(-1)}`);

// "3 שעות ו-12 דקות" / "40 דקות" / "יומיים"
export const formatLeft = (ms) => {
  if (ms >= DAY) {
    const days = Math.round(ms / DAY);
    return days === 1 ? 'יום' : days === 2 ? 'יומיים' : `${days} ימים`;
  }
  const total = Math.max(Math.ceil(ms / MINUTE), 0);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const hours = h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
  const minutes = m === 1 ? 'דקה' : `${m} דקות`;
  if (!h) return minutes;
  return m ? `${hours} ו-${minutes}` : hours;
};

// התאריך (YYYY-MM-DD) באזור זמן מסוים, והשעה בישראל
const dateIn = (now, timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const israelClock = (now) =>
  new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);

const nextDate = (date) => new Date(Date.parse(`${date}T12:00:00Z`) + DAY).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

// איפה אנחנו בטיול: לפני, באחד הימים (עם היום שאחריו), או אחרי
export const tripPhase = (now) => {
  if (now < at(firstDay, '00:00')) return { phase: 'before' };
  const found = findTripDay(now);
  if (found) return { phase: 'during', ...found };
  return { phase: 'after' };
};

// התאריך של "היום": יום הטיול, או התאריך בישראל לפני ואחרי הטיול
const todayDate = (now) => findTripDay(now)?.day.date ?? dateIn(now, 'Asia/Jerusalem');

// היום שהשאלה עוסקת בו: היום, אם הוא מתאים, ואם לא הבא שמתאים. null אחרי הטיול
const focusDay = (now, fits) => {
  const trip = tripPhase(now);
  if (trip.phase === 'after') return null;
  if (trip.phase === 'during' && fits(trip.day)) return { day: trip.day, today: true };
  const after = trip.phase === 'during' ? trip.day.date : '';
  const day = tripDays.find((d) => d.date > after && fits(d));
  return day ? { day, today: false } : null;
};

// כששאלו על יום מסוים ("מחר", "ביום שלישי", "בסנטוריני"), ctx.dayId הוא היום הזה
const chosenDay = (ctx) => (ctx.dayId ? tripDays.find((d) => d.id === ctx.dayId) || null : null);
const isToday = (now, d) => {
  const trip = tripPhase(now);
  return trip.phase === 'during' && trip.day.id === d.id;
};
// היום שהתשובה עוסקת בו: היום שבחרו (fits אומר אם הוא מתאים לשאלה), ואם לא בחרו, כמו focusDay
const target = (ctx, fits) => {
  const d = chosenDay(ctx);
  if (d) return { day: d, today: isToday(ctx.now, d), fits: Boolean(fits(d)) };
  const f = focusDay(ctx.now, fits);
  return f && { ...f, fits: true };
};
const seaDay = (f) => ({
  title: `${f.day.weekday} ${shortDate(f.day.date)}: יום בים`,
  lines: ['הספינה בים כל היום, ולא יורדים לחוף.', f.day.note].filter(Boolean),
  link: f.day.guide,
});

// יום נמל של היום, שבו יש נקודת מפגש וסימון מי חזר לספינה (TripHelper.jsx טוען אותו מהשרת)
export const portDayDate = (now) => {
  const trip = tripPhase(now);
  return trip.phase === 'during' && trip.day.boardBy ? trip.day.date : null;
};

const placeLine = (d) => `${d.weekday} ${shortDate(d.date)} · ${d.place}`;
const whenLabel = (f) => (f.today ? 'היום' : `ב${f.day.weekday} ${shortDate(f.day.date)}`);

const shipTimesLine = (d) => {
  if (d.sea) return 'יום בים, הספינה לא עוגנת.';
  if (d.arrive && d.depart) return `הספינה בנמל ${d.arrive}–${d.depart}.`;
  if (d.depart) return `ההפלגה יוצאת ב-${d.depart}.`;
  if (d.arrive) return `הספינה מגיעה ב-${d.arrive}.`;
  return null;
};

const boardByLine = (d) =>
  d.boardBy ? `${d.boardVerb || 'חוזרים'} לספינה עד ${d.boardBy}${d.boardByLabel ? ` (${d.boardByLabel})` : ''}.` : null;

// מקור נתונים מהשרת: { status: 'loading' | 'ready' | 'error', value }
const source = (ctx, key) => ctx.data?.[key] ?? { status: 'error', value: null };
const ready = (ctx, key) => (source(ctx, key).status === 'ready' ? source(ctx, key).value : null);
const notLoaded = (ctx, key, what, link) => {
  if (source(ctx, key).status === 'loading') return { title: 'רגע, טוען…', lines: [`עוד רגע ${what} יופיעו כאן.`], link };
  return { title: 'לא הצלחנו לטעון', lines: [`לא הצלחנו לטעון את ${what} כרגע. אפשר לנסות שוב כשיש אינטרנט.`], link };
};

// מתי האירוע מתחיל ונגמר (ms), לפי אזור הזמן של אותו יום בטיול
const eventSpan = (ev) => {
  const tz = tripDays.find((d) => d.date === ev.date)?.tz || ISRAEL_SUMMER;
  const start = Date.parse(`${ev.date}T${ev.allDay || !ev.time ? '00:00' : ev.time}:00${tz}`);
  let end = start + HOUR;
  if (ev.allDay || !ev.time) end = start + DAY;
  else if (ev.endTime) end = Date.parse(`${ev.date}T${ev.endTime}:00${tz}`);
  return { start, end };
};
const eventWhen = (ev) => (ev.allDay || !ev.time ? 'כל היום' : ev.endTime ? `${ev.time}–${ev.endTime}` : ev.time);
const eventLine = (ev) => `${eventWhen(ev)} · ${ev.title}${ev.location ? ` · ${ev.location}` : ''}`;

// האירועים בלו״ז של המשתמש ביום מסוים, לפי השעה, בלי מה שסימן שלא מגיע
const eventsOn = (events, date) =>
  (events || [])
    .filter((ev) => ev.date === date && ev.myRsvp !== 'no')
    .sort((a, b) => eventSpan(a).start - eventSpan(b).start);

const eventsCountLine = (events, date, when) => {
  if (!events) return null;
  const n = eventsOn(events, date).length;
  if (!n) return `אין אירועים בלו״ז שלך ${when}.`;
  return n === 1 ? `יש אירוע אחד בלו״ז שלך ${when}.` : `יש ${n} אירועים בלו״ז שלך ${when}.`;
};

// הטיסה של המשפחה (אירוע קבוע בלו״ז, כמו בספירה לאחור בדף הבית)
const myFlight = (events, user) =>
  (events || []).find((e) => e.isFlight && (!user?.family || e.family === user.family)) || null;

const tripOver = {
  title: 'הטיול נגמר',
  lines: [`חזרנו מהטיול ב-${shortDate(lastDay.date)}. מקווים שנהניתם!`],
  link: { to: '/schedule', label: 'ללו״ז המלא' },
};

const daysToTrip = (now) => Math.ceil((at(firstDay, '00:00') - now) / DAY);
const beforeTripLine = (now) => {
  const days = daysToTrip(now);
  return `הטיול מתחיל ב${firstDay.weekday} ${shortDate(firstDay.date)} ברומא${days > 1 ? `, בעוד ${days} ימים` : ''}.`;
};

const describeDay = (d, events, when) =>
  [d.kicker, shipTimesLine(d), boardByLine(d), d.note, eventsCountLine(events, d.date, when)].filter(Boolean);

const tonightLine = (day, next) => {
  if (!next || next.tz === day.tz) return null;
  return `הלילה מזיזים את השעון ${shiftText((tzMinutes(next.tz) - tzMinutes(day.tz)) / 60)}.`;
};

// ===== היום והשעון =====

const answerToday = (ctx) => {
  const { now } = ctx;
  const events = ready(ctx, 'events');
  const chosen = chosenDay(ctx);
  if (chosen && !isToday(now, chosen)) {
    const when = `ב${chosen.weekday} ${shortDate(chosen.date)}`;
    return { title: placeLine(chosen), lines: describeDay(chosen, events, when), link: chosen.guide };
  }
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  if (trip.phase === 'before') {
    return {
      title: 'עוד לא בטיול',
      lines: [beforeTripLine(now), eventsCountLine(events, todayDate(now), 'היום')].filter(Boolean),
      link: { to: '/itinerary', label: 'למסלול' },
    };
  }
  return {
    title: placeLine(trip.day),
    lines: [...describeDay(trip.day, events, 'היום'), tonightLine(trip.day, trip.next)].filter(Boolean),
    link: trip.day.guide,
  };
};

const answerTomorrow = (ctx) => {
  const { now } = ctx;
  if (chosenDay(ctx)) return answerToday(ctx);
  const events = ready(ctx, 'events');
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  if (trip.phase === 'during' && !trip.next) {
    return { title: 'מחר כבר בבית', lines: ['היום הוא היום האחרון של הטיול.'], link: null };
  }
  const tomorrowDate = nextDate(todayDate(now));
  const tomorrow = trip.phase === 'during' ? trip.next : tripDays.find((d) => d.date === tomorrowDate);
  if (!tomorrow) {
    return {
      title: 'מחר עוד לא בטיול',
      lines: [beforeTripLine(now), eventsCountLine(events, tomorrowDate, 'מחר')].filter(Boolean),
      link: { to: '/itinerary', label: 'למסלול' },
    };
  }
  const lines = describeDay(tomorrow, events, 'מחר');
  if (trip.phase === 'during') lines.push(tonightLine(trip.day, trip.next));
  return { title: `מחר: ${placeLine(tomorrow)}`, lines: lines.filter(Boolean), link: tomorrow.guide };
};

const answerCountdown = (ctx) => {
  const { now, user } = ctx;
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  const link = { to: '/', label: 'לספירה לאחור' };
  if (trip.phase === 'during') {
    const i = tripDays.indexOf(trip.day);
    const left = tripDays.length - i - 1;
    return {
      title: `יום ${i + 1} מתוך ${tripDays.length} בטיול`,
      lines: [
        trip.day.kicker,
        left ? `נשארו עוד ${left === 1 ? 'יום אחד' : `${left} ימים`}, עד ${shortDate(lastDay.date)}.` : 'היום הוא היום האחרון.',
      ],
      link,
    };
  }
  const flight = myFlight(ready(ctx, 'events'), user);
  const lines = [beforeTripLine(now), `ב-${shortDate(embarkDay.date)} עולים לספינה, ויורדים ממנה ב-${shortDate(lastDay.date)}.`];
  if (flight) lines.push(`הטיסה שלכם: ${flight.title}, ${shortDate(flight.date)}${flight.time ? ` ב-${flight.time}` : ''}.`);
  const days = daysToTrip(now);
  return { title: days > 1 ? `עוד ${days} ימים לטיול` : 'מחר מתחילים!', lines, link };
};

const answerShipClock = (ctx) => {
  const { now } = ctx;
  const shipDays = ready(ctx, 'shipClock');
  const trip = tripPhase(now);
  const israel = `בישראל: ${israelClock(now)}.`;
  if (trip.phase !== 'during' || trip.day.date < embarkDay.date) {
    return {
      title: 'עוד לא על הספינה',
      lines: [
        trip.phase === 'during' ? `השעה כאן ב${trip.day.place}: ${clockAt(now, trip.day.tz)}.` : null,
        israel,
        trip.phase === 'after'
          ? 'שעון הספינה היה רלוונטי רק בימי ההפלגה.'
          : `שעון הספינה יופיע כאן בימי ההפלגה (${shortDate(embarkDay.date)}–${shortDate(lastDay.date)}).`,
      ].filter(Boolean),
      link: null,
    };
  }

  const d = trip.day;
  const shift = shipDays?.[d.date]?.shift || 0;
  const lines = [];
  if (!d.sea) lines.push(`השעה המקומית ב${d.place}: ${clockAt(now, d.tz)}.`);
  lines.push(israel);
  lines.push(shift
    ? `הספינה ${shiftText(shift)} מהשעה המקומית. השעות בתוכנייה היומית הן לפי שעון הספינה.`
    : 'שעון הספינה היום כמו השעה המקומית.');
  if (!shipDays) lines.push('לא הצלחנו לבדוק אם שעון הספינה עודכן, אז זו השעה לפי לוח ההפלגות.');
  lines.push(tonightLine(d, trip.next));
  return { title: `בספינה עכשיו ${clockAt(now + shift * HOUR, d.tz)}`, lines: lines.filter(Boolean), link: { to: '/', label: 'למסך היום' } };
};

// כל הלילות שבהם השעון זז, וההפרש משעון ישראל (שבאוגוסט הוא ‎+03:00)
const answerClockChanges = ({ now }) => {
  const changes = tripDays.slice(1)
    .map((d, i) => ({ from: tripDays[i], to: d, h: (tzMinutes(d.tz) - tzMinutes(tripDays[i].tz)) / 60 }))
    .filter((c) => c.h !== 0);
  const lines = changes.map((c) => {
    const passed = now >= at(c.to, '00:00');
    return `בלילה שבין ${shortDate(c.from.date)} ל-${shortDate(c.to.date)}: ${shiftText(c.h)}${passed ? ' (כבר עבר)' : ''}.`;
  });
  const trip = tripPhase(now);
  if (trip.phase === 'during') {
    const diff = (tzMinutes(trip.day.tz) - tzMinutes(ISRAEL_SUMMER)) / 60;
    lines.push(diff
      ? `היום השעה כאן ${hoursText(diff)} ${diff > 0 ? 'יותר' : 'פחות'} מבישראל.`
      : 'היום השעה כאן כמו בישראל.');
  }
  lines.push('הספינה מודיעה על שינוי שעון בתוכנייה היומית, וכדאי לבדוק בבוקר שהשעון בטלפון התעדכן.');
  return { title: `השעון זז ${changes.length === 1 ? 'פעם אחת' : `${changes.length} פעמים`} בטיול`, lines, link: null };
};

// כמו בדף מזג האוויר (Weather.jsx): rainyDays הוא אחוז הימים עם גשם
const rainText = (pct) => (pct <= 5 ? 'כמעט אף פעם' : pct <= 25 ? 'מדי פעם, בעיקר סופות קצרות' : 'אפשרי');

// בכל טיול אחר: התחזית האמיתית לפי המקום שנבחר ליום (tripForecast.js), כשהתאריך קרוב.
// dayPoint: המקום של יום (בבדיקות אפשר לתת מקומות בלי לשנות את הטיול)
export const answerForecast = (ctx, dayPoint = (d) => (hasPoint(d) ? d : null)) => {
  const f = target(ctx, (d) => dayPoint(d));
  if (!f) {
    if (tripDays.some((d) => dayPoint(d))) return tripOver;
    return {
      title: 'עוד לא נבחר מקום לתחזית',
      lines: ['מנהלי האתר בוחרים עיר לכל יום בדף "טיולים", ואז התחזית ושעת השקיעה מופיעות כאן ובמסך "היום".'],
      link: null,
    };
  }
  if (!f.fits) {
    return { title: `${whenLabel(f)}: אין מקום לתחזית`, lines: ['ליום הזה עוד לא נבחרה עיר לתחזית מזג האוויר.'], link: null };
  }
  const point = dayPoint(f.day);
  const where = point.weatherPlace?.split(',')[0] || f.day.place;
  const title = where ? `${whenLabel(f)} ב${where}` : whenLabel(f);
  const sun = sunsetForDay({ ...f.day, lat: point.lat, lon: point.lon });
  const sunLine = sun ? `שקיעה ב-${sun.time}.` : null;
  if (!inForecastRange(f.day.date, ctx.now)) {
    return {
      title,
      lines: [`התחזית מופיעה כ-${FORECAST_DAYS} יום לפני התאריך. אז אפשר לשאול שוב, והיא תופיע גם במסך "היום".`, sunLine].filter(Boolean),
      link: null,
    };
  }
  const all = ready(ctx, 'forecast');
  if (!all) {
    if (source(ctx, 'forecast').status === 'loading') return { title: 'רגע, טוען…', lines: ['עוד רגע התחזית תופיע כאן.'], link: null };
    return notLoaded(ctx, 'forecast', 'התחזית', null);
  }
  const day = all[f.day.date];
  if (!day) return { title, lines: ['לא הצלחנו לטעון את התחזית ליום הזה. אפשר לנסות שוב בעוד רגע.', sunLine].filter(Boolean), link: null };
  const d = describeWeather(day.code);
  return {
    title,
    lines: [
      `${d.icon} ${d.text}, ${day.min}°–${day.max}°.`,
      `גשם ${day.rain}% · רוח עד ${day.wind} קמ״ש · UV ${day.uv}.`,
      sunLine,
      'התחזית מ-Open-Meteo.',
    ].filter(Boolean),
    link: null,
  };
};

// חגים לאומיים בימי הטיול (holidays.js). כששאלו על יום מסוים: רק עליו.
// days: ימי הטיול (בבדיקות אפשר לתת ימים אחרים)
export const answerHolidays = (ctx, days = tripDays) => {
  const known = days.filter((d) => d.country && !d.sea);
  if (!known.length) {
    return {
      title: 'עוד לא ידוע באילו מדינות נהיה',
      lines: ['כשמנהלי האתר בוחרים עיר לכל יום בדף "טיולים", החגים הלאומיים של אותה מדינה מופיעים כאן, במסך "היום" ובתוכנית הטיול.'],
      link: null,
    };
  }
  const map = ready(ctx, 'holidays');
  if (!map) {
    if (source(ctx, 'holidays').status === 'loading') return { title: 'רגע, טוען…', lines: ['עוד רגע רשימת החגים תופיע כאן.'], link: null };
    return notLoaded(ctx, 'holidays', 'רשימת החגים', null);
  }
  const chosen = ctx.dayId ? days.find((d) => d.id === ctx.dayId) || null : null;
  const line = (d) => `🎌 ${d.weekday} ${shortDate(d.date)} ב${d.place}: ${map[d.date].map(holidayLabel).join(' · ')}.`;
  const closed = 'בימי חג חנויות, מסעדות ואתרים עלולים להיות סגורים או לפתוח בשעות מקוצרות.';
  if (chosen) {
    const when = whenLabel({ day: chosen, today: isToday(ctx.now, chosen) });
    if (!map[chosen.date]) {
      return {
        title: `${when}: אין חג לאומי`,
        lines: [chosen.country && !chosen.sea ? `לא מצאנו חג לאומי ב${countryName(chosen.country)} ביום הזה.` : 'ליום הזה לא ידוע באיזו מדינה נהיה.'],
        link: null,
      };
    }
    return { title: `${when}: חג לאומי`, lines: [line(chosen), closed], link: { to: '/plan', label: 'לתוכנית הטיול' } };
  }
  const list = known.filter((d) => map[d.date]);
  if (!list.length) {
    return { title: 'אין חגים לאומיים בימי הטיול', lines: ['לא מצאנו חג לאומי באף יום של הטיול, במדינות שבהן נהיה.', 'הרשימה מ-Nager.Date.'], link: null };
  }
  return {
    title: list.length === 1 ? 'יום חג אחד בטיול' : `${list.length} ימי חג בטיול`,
    lines: [...list.map(line), closed, 'הרשימה מ-Nager.Date.'],
    link: { to: '/plan', label: 'לתוכנית הטיול' },
  };
};

const answerWeather = (ctx) => {
  if (!features.main) return answerForecast(ctx);
  const f = target(ctx, (d) => d.weather && weather[d.weather]);
  if (!f) return tripOver;
  if (!f.fits) {
    return { title: `${whenLabel(f)}: יום בים`, lines: ['ליום בים אין לנו ממוצע מזג אוויר. ביום שלפניו ושאחריו יש.'], link: f.day.guide };
  }
  const w = weather[f.day.weather];
  const c = w.climate;
  return {
    title: `${whenLabel(f)} ב${f.day.place}`,
    lines: [
      `בדרך כלל ${c.min}°–${c.max}°, משבי רוח עד ${c.wind} קמ״ש. גשם: ${rainText(c.rainyDays)}.`,
      `שקיעה בסביבות ${c.sunset}${c.sea ? `, והים בסביבות ${c.sea}°` : ''}.`,
      w.tip,
      'זה ממוצע של השנים האחרונות. כשהתאריך מתקרב, התחזית מופיעה במסך היום ובמדריך.',
    ].filter(Boolean),
    link: f.day.guide,
  };
};

// ===== הספינה והנמל =====

const nextBoardDay = (afterDate) => tripDays.find((d) => d.boardBy && d.date > afterDate);
const nextBoardLine = (d) =>
  d ? `הבא בתור: ${d.weekday} ${shortDate(d.date)} ב${d.place}. ${boardByLine(d)}` : 'אין עוד ימים שבהם חוזרים לספינה.';

const shipShiftLine = (d, time, shipDays) => {
  const shift = shipDays?.[d.date]?.shift || 0;
  if (!shift) return null;
  return `שעון הספינה היום ${shiftText(shift)} מהשעה המקומית, אז בשעון הספינה זה ${plusMinutes(time, shift * 60)}. השעה הקובעת היא זו שבתוכנייה היומית.`;
};

// שעת החזרה ביום אחר (לא היום)
const boardByOn = (d, link) => {
  const when = `ב${d.weekday} ${shortDate(d.date)}`;
  if (!d.boardBy) {
    let why = 'לא יורדים מהספינה ביום הזה.';
    if (d.date < embarkDay.date) why = 'זה לפני שעולים לספינה.';
    else if (d.sea) why = 'זה יום בים, ולא יורדים מהספינה.';
    else if (d.id === lastDay.id) why = 'ביום הזה יורדים מהספינה בסוף ההפלגה.';
    return { title: `${when} אין שעת חזרה לספינה`, lines: [why, nextBoardLine(nextBoardDay(d.date))], link };
  }
  const lines = [shipTimesLine(d)];
  if (d.planMargin) lines.push(`כדאי להתחיל לחזור לפחות ${d.planMargin} דקות לפני, בגלל ${d.planMarginWhy}.`);
  return { title: `${when} ב${d.place}: ${d.boardVerb || 'חוזרים'} לספינה עד ${d.boardBy}`, lines: lines.filter(Boolean), link };
};

const answerBoardBy = (ctx) => {
  const { now } = ctx;
  const shipDays = ready(ctx, 'shipClock');
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  const link = { to: '/itinerary', label: 'לכל שעות ההפלגה' };
  if (trip.phase === 'before') {
    if (chosenDay(ctx)) return boardByOn(chosenDay(ctx), link);
    return { title: 'עוד לא עלינו לספינה', lines: [beforeTripLine(now), nextBoardLine(nextBoardDay(''))], link };
  }

  const chosen = chosenDay(ctx);
  if (chosen && chosen.id !== trip.day.id) return boardByOn(chosen, link);

  const d = trip.day;
  if (!d.boardBy) {
    let why = 'היום לא יורדים מהספינה.';
    if (d.date < embarkDay.date) why = 'עוד לא עלינו לספינה.';
    else if (d.sea) why = 'היום יום בים, לא יורדים מהספינה.';
    else if (!trip.next) why = 'היום יורדים מהספינה בסוף ההפלגה.';
    return { title: 'היום אין שעת חזרה לספינה', lines: [why, nextBoardLine(nextBoardDay(d.date))], link };
  }

  const verb = d.boardVerb || 'חוזרים';
  const boardBy = at(d, d.boardBy);
  const depart = at(d, d.depart);
  if (now < boardBy) {
    const lines = [`נותרו ${formatLeft(boardBy - now)}. ההפלגה יוצאת ב-${d.depart}.`];
    if (d.planMargin) lines.push(`כדאי להתחיל לחזור לפחות ${d.planMargin} דקות לפני, בגלל ${d.planMarginWhy}.`);
    lines.push(shipShiftLine(d, d.boardBy, shipDays));
    return { title: `היום ${verb} לספינה עד ${d.boardBy}`, lines: lines.filter(Boolean), link };
  }
  if (now < depart) {
    return { title: 'כולם צריכים להיות כבר על הספינה', lines: [`השעה ${d.boardBy} כבר עברה, וההפלגה יוצאת ב-${d.depart}.`], link };
  }
  return { title: `הפלגנו מ${d.place}`, lines: [`הספינה יצאה ב-${d.depart}.`, nextBoardLine(nextBoardDay(d.date))], link };
};

// בלי יום נמל היום: מה לענות על נקודת המפגש ועל מי חזר לספינה
const noPortDayToday = (now) => {
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  const next = nextBoardDay(trip.phase === 'during' ? trip.day.date : '');
  return {
    title: 'היום אין יום נמל',
    lines: [
      'נקודת מפגש וסימון מי חזר לספינה יש בימי נמל, במסך היום בדף הבית.',
      next ? `יום הנמל הבא: ${next.weekday} ${shortDate(next.date)} ב${next.place}.` : null,
    ].filter(Boolean),
    link: { to: '/', label: 'למסך היום' },
  };
};

// נקודת המפגש והסימון מי חזר נקבעים ביום עצמו
const onTheDay = (ctx, what) => {
  const d = chosenDay(ctx);
  if (!d || isToday(ctx.now, d)) return null;
  return {
    title: `${what} נקבעים ביום עצמו`,
    lines: [
      d.boardBy
        ? `ב${d.weekday} ${shortDate(d.date)} ב${d.place} זה יופיע במסך היום בדף הבית. ${boardByLine(d)}`
        : `ב${d.weekday} ${shortDate(d.date)} לא יורדים לחוף, אז אין נקודת מפגש.`,
    ],
    link: { to: '/', label: 'למסך היום' },
  };
};

const answerMeeting = (ctx) => {
  const other = onTheDay(ctx, 'נקודת המפגש והשעה');
  if (other) return other;
  if (!portDayDate(ctx.now)) return noPortDayToday(ctx.now);
  const link = { to: '/', label: 'למסך היום' };
  const port = ready(ctx, 'portDay');
  if (!port) return notLoaded(ctx, 'portDay', 'נקודת המפגש', link);
  const today = findTripDay(ctx.now).day;
  const m = port.meeting;
  if (!m) {
    return { title: 'עוד לא נקבעה נקודת מפגש', lines: ['אפשר לקבוע אותה במסך היום, וכולם יקבלו התראה.', boardByLine(today)], link };
  }
  return {
    title: `${m.place}${m.time ? ` · ${m.time}` : ''}`,
    lines: [`נקודת המפגש של היום${m.updatedBy ? ` (עדכן/ה: ${m.updatedBy})` : ''}.`, boardByLine(today)],
    link,
  };
};

// רק המשפחה של המשתמש בשמות, ושאר הקבוצה רק במספר
const answerAboard = (ctx) => {
  const other = onTheDay(ctx, 'הסימון מי חזר לספינה, והרשימה,');
  if (other) return other;
  if (!portDayDate(ctx.now)) return noPortDayToday(ctx.now);
  const link = { to: '/', label: 'לסימון במסך היום' };
  const port = ready(ctx, 'portDay');
  if (!port) return notLoaded(ctx, 'portDay', 'הרשימה', link);
  const mine = port.people.find((p) => p.id === port.me);
  const family = mine?.family ? port.people.filter((p) => p.family === mine.family) : mine ? [mine] : [];
  const back = family.filter((p) => p.aboard).map((p) => p.name);
  const missing = family.filter((p) => !p.aboard).map((p) => p.name);
  const total = port.people.filter((p) => p.aboard).length;
  return {
    title: missing.length ? `עוד לא סומנו: ${listOf(missing)}` : 'כל המשפחה על הספינה ✓',
    lines: [
      back.length ? `כבר על הספינה: ${listOf(back)}.` : 'עוד אף אחד מהמשפחה לא סומן שחזר.',
      `בכל הקבוצה סומנו ${total} מתוך ${port.people.length}.`,
    ],
    link,
  };
};

// המדריך של היעד (לרומא יש מדריך נפרד, RomeGuide.jsx)
const romeOnly = (f) => ({
  title: `${whenLabel(f)} ב${f.day.place}`,
  lines: ['כל המידע על רומא ועל הנמל בצ׳יוויטווקיה נמצא במדריך לרומא.'],
  link: f.day.guide,
});

const answerGetOff = (ctx) => {
  const f = target(ctx, (d) => destinations[d.id]);
  if (!f) return tripOver;
  if (!f.fits) return f.day.sea ? seaDay(f) : romeOnly(f);
  const dest = destinations[f.day.id];
  return {
    title: `${dest.port.title} · ${f.day.place}`,
    lines: [
      ...(f.today ? [] : [`הנמל הבא: ${f.day.weekday} ${shortDate(f.day.date)}.`]),
      ...dest.port.items,
      ...(dest.transport || []).slice(0, 3).map((t) => `${t.stop} (${t.line}): ${t.what}`),
    ],
    link: f.day.guide,
  };
};

const answerSights = (ctx) => {
  const f = target(ctx, (d) => !d.sea);
  if (!f) return tripOver;
  if (!f.fits) return seaDay(f);
  const dest = destinations[f.day.id];
  if (!dest) return romeOnly(f);
  return {
    title: `${whenLabel(f)} ב${f.day.place}`,
    lines: dest.routes.map((r) => `${r.title}: ${r.stops.join(' ← ')}.${r.note ? ` ${r.note}` : ''}`),
    link: f.day.guide,
  };
};

const answerMoney = (ctx) => {
  const f = target(ctx, (d) => d.country);
  if (!f) return tripOver;
  if (!f.fits) return seaDay(f);
  const dest = destinations[f.day.id];
  const fact = dest?.facts.find((x) => x.currencies);
  const codes = fact?.currencies || [COUNTRY_CURRENCY[f.day.country]];
  const tips = dest ? [...dest.port.items, ...(dest.tips || [])].filter((t) => /מטבע|לירה|אירו|מזומן|דולר|אשראי/.test(t)) : [];
  const lines = [fact?.note, ...tips].filter(Boolean);
  return {
    title: `${whenLabel(f)} ב${f.day.place}: ${CURRENCIES[codes[0]] || codes[0]}`,
    lines: lines.length ? lines : ['כדאי להחזיק מעט מזומן לטיפים ולקניות קטנות.'],
    link: f.day.guide,
  };
};

const answerPhrases = (ctx) => {
  const f = target(ctx, (d) => d.country);
  if (!f) return tripOver;
  if (!f.fits) return seaDay(f);
  const lang = languages[COUNTRY_LANGUAGE[f.day.country]];
  return {
    title: `${lang.name} · ${whenLabel(f)} ב${f.day.place}`,
    lines: [
      ...lang.phrases.filter((p) => PHRASES.includes(p.he)).map((p) => `${p.he}: ${p.latin || p.text} (${p.say})`),
      lang.tip,
    ].filter(Boolean),
    link: f.day.guide,
  };
};

// ===== שלי =====

const answerNextEvent = (ctx) => {
  const { now } = ctx;
  const link = { to: '/schedule', label: 'ללו״ז המלא' };
  const events = ready(ctx, 'events');
  if (!events) return notLoaded(ctx, 'events', 'הלו״ז שלך', link);

  const upcoming = events
    .filter((ev) => ev.myRsvp !== 'no')
    .map((ev) => ({ ev, ...eventSpan(ev) }))
    .filter((x) => x.end > now)
    .sort((a, b) => a.start - b.start);
  if (!upcoming.length) return { title: 'אין אירועים קרובים', lines: ['אין עוד אירועים בלו״ז שלך.'], link };

  const describe = ({ ev, start }) => {
    const where = ev.location ? ` · ${ev.location}` : '';
    if (start <= now) return `${ev.title} (${eventWhen(ev)})${where}`;
    return `${ev.title}, ${formatDay(ev.date)} · ${eventWhen(ev)}${where}`;
  };

  const [nextUp, after] = upcoming;
  const lines = [describe(nextUp)];
  if (nextUp.start > now) lines.push(`מתחיל בעוד ${formatLeft(nextUp.start - now)}.`);
  if (after) lines.push(`ואחריו: ${describe(after)}`);
  return {
    title: nextUp.start <= now ? 'עכשיו בלו״ז שלך' : 'הבא בלו״ז שלך',
    lines,
    link: { to: `/schedule/${nextUp.ev.id}`, label: 'לפרטי האירוע' },
  };
};

const answerMyDay = (ctx) => {
  const link = { to: '/schedule', label: 'ללו״ז המלא' };
  const events = ready(ctx, 'events');
  if (!events) return notLoaded(ctx, 'events', 'הלו״ז שלך', link);
  const chosen = chosenDay(ctx);
  const when = chosen && !isToday(ctx.now, chosen) ? `ב${chosen.weekday} ${shortDate(chosen.date)}` : 'היום';
  const today = eventsOn(events, chosen ? chosen.date : todayDate(ctx.now));
  if (!today.length) return { title: `אין אירועים בלו״ז שלך ${when}`, lines: [], link };
  return {
    title: today.length === 1 ? `אירוע אחד בלו״ז שלך ${when}` : `${today.length} אירועים בלו״ז שלך ${when}`,
    lines: today.map(eventLine),
    link,
  };
};

const answerPlan = (ctx) => {
  const f = target(ctx, (d) => !d.sea);
  if (!f) return tripOver;
  if (!f.fits) return seaDay(f);
  const link = { to: `/plan?day=${f.day.date}`, label: 'לתוכנית הטיול' };
  const plan = ready(ctx, 'plan');
  if (!plan) return notLoaded(ctx, 'plan', 'התוכנית', link);
  const items = plan.items.filter((i) => i.date === f.day.date);
  const title = `התוכנית ${whenLabel(f)} ב${f.day.place}`;
  if (!items.length) return { title, lines: ['עוד אין תוכנית ליום הזה.'], link };
  return {
    title,
    lines: items.flatMap((i) => [
      `${i.start}${i.end ? `–${i.end}` : ''} · ${i.title}${i.who ? ` (${i.who})` : ''}`,
      ...checkItem(i, f.day).map((issue) => `⚠️ ${issue.text}`),
    ]),
    link,
  };
};

const dueText = (due, today) => {
  const n = daysBetween(today, due);
  if (n === 0) return 'היום';
  if (n === 1) return 'מחר';
  if (n === -1) return 'אתמול';
  if (n < 0) return `לפני ${-n} ימים`;
  return `בעוד ${n} ימים`;
};

// המשימות שלי ומשימות לכולם (בלי משימות שהוטלו על אחרים)
const answerTasks = (ctx) => {
  const link = { to: '/tasks', label: 'לכל המשימות' };
  const data = ready(ctx, 'tasks');
  if (!data) return notLoaded(ctx, 'tasks', 'המשימות', link);
  const today = todayDate(ctx.now);
  const open = data.tasks
    .filter((t) => !t.done && (!t.assignee || t.assignee === data.me))
    .sort((a, b) => a.due.localeCompare(b.due));
  if (!open.length) return { title: 'אין משימות פתוחות 🎉', lines: [], link };
  const shown = open.slice(0, 6).map((t) => `${t.title} · ${dueText(t.due, today)}${t.assignee ? ' (שלך)' : ''}`);
  if (open.length > 6) shown.push(`ועוד ${open.length - 6} במסך המשימות.`);
  const late = open.filter((t) => t.due < today).length;
  return {
    title: `${open.length === 1 ? 'משימה פתוחה אחת' : `${open.length} משימות פתוחות`}${late ? `, ${late} באיחור` : ''}`,
    lines: shown,
    link,
  };
};

const answerPacking = (ctx) => {
  const link = { to: '/personal-checklist', label: 'לצ׳ק ליסט האישי' };
  const data = ready(ctx, 'checklist');
  if (!data) return notLoaded(ctx, 'checklist', 'הצ׳ק ליסט', link);
  const left = data.items.filter((i) => !i.done);
  if (!left.length) return { title: 'הכול מסומן ✓', lines: [`כל ${data.items.length} הפריטים ברשימה שלך מסומנים.`], link };
  return {
    title: `נשארו ${left.length} מתוך ${data.items.length}`,
    lines: [...left.map((i) => i.text), ...(data.isDefault ? ['זו הרשימה הבסיסית. אפשר לערוך אותה בצ׳ק ליסט האישי.'] : [])],
    link,
  };
};

const answerCabinTasks = (ctx) => {
  const link = { to: '/cabin-checklist', label: 'לצ׳ק ליסט החדר' };
  if (!findCabin(ctx.user)) return { title: 'עדיין לא שויכת לחדר', lines: ['הצ׳ק ליסט של החדר יופיע כשתשויך לחדר.'], link };
  const tasks = ready(ctx, 'cabinTasks');
  if (!tasks) return notLoaded(ctx, 'cabinTasks', 'הצ׳ק ליסט של החדר', link);
  const open = tasks.filter((t) => !t.isCompleted);
  if (!open.length) return { title: 'הכול סגור בחדר ✓', lines: [tasks.length ? 'כל המשימות של החדר סומנו.' : 'עוד אין משימות לחדר.'], link };
  return {
    title: open.length === 1 ? 'משימה פתוחה אחת בחדר' : `${open.length} משימות פתוחות בחדר`,
    lines: open.map((t) => `${t.text}${t.assignedTo ? ` (באחריות ${t.assignedTo})` : ''}`),
    link,
  };
};

const answerFlight = (ctx) => {
  const link = { to: '/', label: 'לספירה לאחור' };
  const events = ready(ctx, 'events');
  if (!events) return notLoaded(ctx, 'events', 'הטיסה', link);
  const flight = myFlight(events, ctx.user);
  if (!flight) {
    return { title: 'הטיסה עוד לא בלו״ז', lines: ['כשהטיסה של המשפחה תתווסף ללו״ז, היא תופיע כאן ובדף הבית.'], link };
  }
  const { start } = eventSpan(flight);
  return {
    title: flight.title,
    lines: [
      `${formatDay(flight.date)}${flight.time ? `, המראה ב-${flight.time}` : ''}${flight.endTime ? ` ונחיתה ב-${flight.endTime}` : ''}.`,
      flight.location || null,
      ctx.now < start ? `בעוד ${formatLeft(start - ctx.now)}.` : null,
      'כדאי לוודא את השעות מול כרטיס הטיסה.',
    ].filter(Boolean),
    link: { to: `/schedule/${flight.id}`, label: 'לפרטי הטיסה' },
  };
};

const answerCabin = ({ user }) => {
  const cabin = findCabin(user);
  const link = { to: '/cabin', label: 'לפרטי החדר' };
  if (!cabin) return { title: 'עדיין לא שויכת לחדר', lines: ['כשהחדרים ישויכו, החדר שלך יופיע כאן.'], link };
  const deck = deckOf(cabin.number);
  return {
    title: `חדר ${cabin.number}`,
    lines: [deck ? `בסיפון ${deck}.` : null, cabin.known ? `${cabin.type} (${cabin.typeEn}).` : null].filter(Boolean),
    link,
  };
};

// ===== חירום =====

const missionLine = (m) => `${m.name} (${m.where}): ${m.lines.map((l) => `${l.label} ${l.number}`).join(' · ')}`;

// המדינה שבה נמצאים היום (null ביום בים, ולפני ואחרי הטיול)
// כששאלו על יום מסוים, המדינה והספינה של אותו יום
const countryNow = (now, ctx = {}) => {
  const d = chosenDay(ctx);
  if (d) return d.country || null;
  const trip = tripPhase(now);
  return trip.phase === 'during' ? trip.day.country || null : null;
};
const cruiseNow = (now, ctx = {}) => {
  const d = chosenDay(ctx);
  if (d) return d.date >= embarkDay.date;
  const trip = tripPhase(now);
  return trip.phase === 'during' && trip.day.date >= embarkDay.date;
};

const SHIP_PHONE = 'על הספינה: מתקשרים מהטלפון שבחדר. מספר החירום של הספינה כתוב על הטלפון עצמו.';

// הפרטים שמנהלים מילאו (null עד שנטענו, או כשאין אינטרנט, ואז התשובות אומרות איפה למצוא אותם)
const helperInfo = (ctx) => ready(ctx, 'helperInfo');
const shipPhoneLine = (ctx) => {
  const number = helperInfo(ctx)?.shipEmergency;
  return number ? `על הספינה: מספר החירום של הספינה הוא ${number}, מהטלפון שבחדר.` : SHIP_PHONE;
};
const portAgentOf = (ctx, day) => (day ? helperInfo(ctx)?.portAgents?.[day.id] || null : null);
const SHIP_MEDICAL = 'על הספינה יש מרכז רפואי, והטיפול בו בתשלום (ביטוח הנסיעות מכסה אותו בדרך כלל).';
const emergencyLink = { to: '/emergency', label: 'לכל מידע החירום' };

// בטיול שאינו ההפלגה שלנו: מספרי החירום לפי סוג הטיול והמספרים שמנהלי האתר הוסיפו (tripEmergency.js)
const tripInfo = () => tripEmergency(shownTrip);
const tripSos = () => {
  const info = tripInfo();
  const lines = info.abroad
    ? [`${info.sos}: משטרה, אמבולנס וכיבוי אש בכל מדינות האיחוד האירופי ובמדינות רבות נוספות. כדאי לבדוק מראש את המספר המקומי ביעד.`]
    : info.general.map(lineText);
  if (shownTrip.kind === 'cruise') lines.push(SHIP_PHONE);
  lines.push(...info.lines.map(lineText));
  if (info.mfa) lines.push(`חדר המצב של משרד החוץ, 24/7: ${info.mfa}.`);
  if (info.note) lines.push(info.note);
  return { title: `חירום: ${info.sos}`, lines, link: emergencyLink };
};

const answerSos = (ctx) => {
  if (!features.main) return tripSos();
  const { now } = ctx;
  const country = countryNow(now, ctx);
  const lines = [`${SOS_NUMBER}: משטרה, אמבולנס וכיבוי אש, בכל היעדים בטיול.`];
  if (country === 'gr') lines.push(`משטרת יוון: ${GREECE_POLICE}.`);
  if (cruiseNow(now, ctx)) lines.push(shipPhoneLine(ctx));
  if (country) lines.push(missionLine(missionFor(country)));
  else lines.push(...missions.map(missionLine));
  lines.push(...tripInfo().lines.map(lineText));
  lines.push(`חדר המצב של משרד החוץ, 24/7: ${MFA_SITUATION_ROOM}.`);
  return { title: country ? `חירום ב${COUNTRY_NAMES[country]}: ${SOS_NUMBER}` : `חירום: ${SOS_NUMBER}`, lines, link: emergencyLink };
};

// הנמל הבא שבו הספינה עוגנת, למי שפספס אותה
const nextArrival = (afterDate) => tripDays.find((d) => d.arrive && d.date > afterDate);

const answerMissedShip = (ctx) => {
  const trip = tripPhase(ctx.now);
  const today = chosenDay(ctx) || (trip.phase === 'during' ? trip.day : null);
  const lines = [];
  const when = !today || isToday(ctx.now, today) ? 'היום' : `ב${today.weekday} ${shortDate(today.date)}`;
  if (today?.boardBy) lines.push(`${when} ${today.boardVerb || 'חוזרים'} לספינה עד ${today.boardBy}, וההפלגה ב-${today.depart}. הספינה לא מחכה למי שמאחר מטיול עצמאי.`);
  else lines.push('הספינה לא מחכה למי שמאחר מטיול עצמאי. ה-All Aboard הוא חצי שעה לפני ההפלגה.');
  const agent = today?.boardBy ? portAgentOf(ctx, today) : null;
  if (agent) lines.push(`אם ברור שלא תספיקו: מתקשרים לסוכן הנמל של הספינה ב${today.place}: ${agent}.`);
  else lines.push('אם ברור שלא תספיקו: מתקשרים לסוכן הנמל של הספינה. המספר מופיע בתוכנייה היומית (Cruise Compass), אז כדאי לצלם אותה בבוקר.');
  const next = today?.boardBy ? nextArrival(today.date) : null;
  if (next) lines.push(`מי שפספס מגיע לנמל הבא על חשבונו: ${next.place}, ${next.weekday} ${shortDate(next.date)}, הספינה מגיעה ב-${next.arrive}.`);
  else lines.push('מי שפספס את הספינה מגיע לנמל הבא על חשבונו.');
  lines.push('בשביל זה צריך דרכון, אז כדאי לצאת לחוף עם תעודה מזהה, כרטיס SeaPass וצילום של הדרכון בטלפון.');
  return { title: 'מאחרים לחזור לספינה', lines, link: { to: '/emergency#what-if', label: 'למה עושים אם…' } };
};

const answerLost = (ctx) => {
  const { now, user } = ctx;
  if (!features.main) {
    const info = tripInfo();
    return {
      title: 'מישהו לא עונה או הלך לאיבוד',
      lines: [
        'קובעים מראש נקודת מפגש ושעה לחזור אליה, ושומרים את הטלפונים של כולם.',
        ...(shownTrip.kind === 'cruise' ? ['על הספינה: פונים לדלפק שירות האורחים.'] : []),
        `בחירום: ${info.sos}.`,
      ],
      link: { to: '/emergency#what-if', label: 'למה עושים אם…' },
    };
  }
  const lines = [];
  if (portDayDate(now)) {
    const port = ready(ctx, 'portDay');
    const m = port?.meeting;
    if (m) lines.push(`נקודת המפגש של היום: ${m.place}${m.time ? ` ב-${m.time}` : ''}.`);
    else if (port) lines.push('היום עוד לא נקבעה נקודת מפגש. אפשר לקבוע אותה במסך היום.');
    lines.push(boardByLine(findTripDay(now).day));
  } else {
    lines.push('בכל נמל קובעים מראש נקודת מפגש ושעה לחזור אליה.');
  }
  if (cruiseNow(now)) lines.push('על הספינה: פונים לדלפק Guest Services.');
  const cabin = findCabin(user);
  lines.push(`לילדים כדאי לתת פתק עם שם הספינה (${SHIP_NAME})${cabin ? `, מספר החדר (${cabin.number})` : ', מספר החדר'} ומספר טלפון של מבוגר.`);
  lines.push(`בחירום: ${SOS_NUMBER}.`);
  return { title: 'מישהו לא עונה או הלך לאיבוד', lines, link: { to: '/emergency#what-if', label: 'למה עושים אם…' } };
};

const answerPassport = (ctx) => {
  if (!features.main) {
    const info = tripInfo();
    return info.abroad
      ? {
        title: 'הדרכון אבד או נגנב',
        lines: [
          'מגישים תלונה במשטרה המקומית ושומרים את האישור.',
          'פונים לנציגות ישראל במדינה (שגרירות או קונסוליה).',
          ...info.lines.map(lineText),
          `כשאין מענה: חדר המצב של משרד החוץ, 24/7: ${info.mfa}.`,
        ],
        link: emergencyLink,
      }
      : {
        title: 'תעודה מזהה אבדה או נגנבה',
        lines: ['מגישים תלונה במשטרה (100) ושומרים את האישור.', 'תעודה חדשה מוציאים ברשות האוכלוסין וההגירה.'],
        link: emergencyLink,
      };
  }
  const country = countryNow(ctx.now, ctx);
  const lines = [
    `מגישים תלונה במשטרה המקומית${country === 'gr' ? ` (${GREECE_POLICE})` : ''} ושומרים את האישור.`,
    ...(country ? [missionLine(missionFor(country))] : missions.map(missionLine)),
  ];
  const note = country && missionFor(country).note;
  if (note) lines.push(note);
  lines.push('אם זה קרה בנמל, מעדכנים גם את דלפק Guest Services בספינה.');
  return { title: 'הדרכון אבד או נגנב', lines, link: { to: '/emergency#missions', label: 'לנציגויות ישראל' } };
};

const answerMedical = (ctx) => {
  const insurance = helperInfo(ctx)?.family?.insuranceLine;
  if (!features.main) {
    const info = tripInfo();
    const lines = [];
    if (shownTrip.kind === 'cruise') lines.push(SHIP_PHONE);
    if (info.abroad) {
      lines.push(insurance
        ? `כשאפשר, מתקשרים גם למוקד ביטוח הנסיעות של המשפחה (${insurance}), לפני שמשלמים על טיפול.`
        : 'כשאפשר, מתקשרים גם למוקד 24 השעות של ביטוח הנסיעות, לפני שמשלמים על טיפול.');
    } else {
      lines.push('מד״א: 101, אמבולנס ועזרה ראשונה.');
    }
    return { title: `בחירום: ${info.sos}`, lines, link: emergencyLink };
  }
  return {
    title: `בחירום: ${SOS_NUMBER}`,
    lines: [
      ...(cruiseNow(ctx.now, ctx) ? [shipPhoneLine(ctx)] : []),
      SHIP_MEDICAL,
      ...(insurance
        ? [
          `בחוף: כשאפשר, מתקשרים גם למוקד ביטוח הנסיעות של המשפחה (${insurance}), לפני שמשלמים על טיפול.`,
          'את מספר הפוליסה שומרים בטלפון. הוא לא נשמר באתר.',
        ]
        : [
          'בחוף: כשאפשר, מתקשרים גם למוקד 24 השעות של ביטוח הנסיעות, לפני שמשלמים על טיפול.',
          'את מספר המוקד ואת מספר הפוליסה שומרים בטלפון.',
        ]),
    ],
    link: emergencyLink,
  };
};

// תחנת ההתכנסות של החדר: לתרגיל הבטיחות ולחירום על הספינה
const answerMuster = (ctx) => {
  const station = helperInfo(ctx)?.musterStation;
  const lines = [
    'ביום העלייה לספינה עושים תרגיל בטיחות קצר, ובו מגיעים לתחנה הזו.',
    'בחירום על הספינה (שבע צפירות קצרות ואחת ארוכה) הולכים ישר לתחנה, בלי לחזור לחדר ובלי מעליות.',
  ];
  if (station) return { title: `תחנת ההתכנסות שלך: ${station}`, lines, link: emergencyLink };
  return {
    title: 'תחנת ההתכנסות',
    lines: ['התחנה של כל חדר כתובה על כרטיס ה-SeaPass ובאפליקציה של Royal Caribbean.', ...lines],
    link: emergencyLink,
  };
};

// הטלפונים של בני המשפחה שלי, כפי שמנהל המשפחה מילא. השרת מחזיר רק את המשפחה של המשתמש המחובר
const answerFamilyPhones = (ctx) => {
  const info = helperInfo(ctx);
  if (!info) return notLoaded(ctx, 'helperInfo', 'הטלפונים של המשפחה');
  const title = 'טלפונים של המשפחה';
  if (!info.family) return { title, lines: ['החשבון שלך עוד לא משויך למשפחה, אז אין כאן טלפונים.'] };
  if (!info.family.phones?.length) {
    return { title, lines: ['עוד לא נשמרו טלפונים של המשפחה. מנהל המשפחה יכול להוסיף אותם בדף "פרטים לצ׳אט".'] };
  }
  return {
    title,
    lines: [...info.family.phones.map((p) => `${p.name}: ${p.number}`), 'רק בני המשפחה רואים את המספרים האלה.'],
  };
};

const answerCallShip = ({ user }) => {
  const cabin = findCabin(user);
  return {
    title: SHIP_FROM_HOME.number,
    lines: [
      `קרובים בארץ יכולים להתקשר לספינה במספר הזה. העלות ${SHIP_FROM_HOME.cost} לדקה, בכרטיס אשראי, ועוד עלות השיחה לחו״ל.`,
      `צריך לומר את שם הספינה (${SHIP_NAME}), את שם האורח ואת מספר החדר${cabin ? ` (${cabin.number})` : ''}.`,
      'בין בני המשפחה על הספינה: צ׳אט באפליקציה של Royal Caribbean דרך ה-Wi-Fi של הספינה, או מהטלפון בחדר לחדר.',
    ],
    link: { to: '/emergency#ship', label: 'לקשר עם הספינה' },
  };
};

const answerBeforeAshore = (ctx) => {
  const f = target(ctx, (d) => d.boardBy && d.date > embarkDay.date);
  if (f && !f.fits && f.day.sea) return seaDay(f);
  const agent = f?.fits ? portAgentOf(ctx, f.day) : null;
  return {
    title: 'לפני שיורדים לחוף',
    lines: [
      'כרטיס SeaPass ותעודה מזהה (ומי שצריך, דרכון)',
      f?.fits
        ? `שעת החזרה (${whenLabel(f)} ב${f.day.place}: עד ${f.day.boardBy}) ומספר סוכן הנמל${agent ? ` (${agent})` : ' מהתוכנייה היומית'}`
        : 'שעת ה-All Aboard ומספר סוכן הנמל מהתוכנייה היומית',
      'טלפון טעון, ומטען נייד',
      'מזומן קטן במטבע המקומי',
      'מים, כובע וקרם הגנה',
    ],
    link: { to: '/emergency#before-ashore', label: 'לרשימה בדף החירום' },
  };
};

const ANSWERS = {
  today: answerToday,
  tomorrow: answerTomorrow,
  countdown: answerCountdown,
  shipClock: answerShipClock,
  clockChanges: answerClockChanges,
  weather: answerWeather,
  holidays: answerHolidays,
  boardBy: answerBoardBy,
  meeting: answerMeeting,
  aboard: answerAboard,
  getOff: answerGetOff,
  sights: answerSights,
  money: answerMoney,
  phrases: answerPhrases,
  nextEvent: answerNextEvent,
  myDay: answerMyDay,
  plan: answerPlan,
  tasks: answerTasks,
  packing: answerPacking,
  cabinTasks: answerCabinTasks,
  flight: answerFlight,
  cabin: answerCabin,
  familyPhones: answerFamilyPhones,
  sos: answerSos,
  muster: answerMuster,
  missedShip: answerMissedShip,
  lost: answerLost,
  passport: answerPassport,
  medical: answerMedical,
  callShip: answerCallShip,
  beforeAshore: answerBeforeAshore,
};

// ctx: { now, user, data: { [source]: { status, value } }, dayId? } · dayId: כששאלו על יום מסוים בטיול
export const answerQuestion = (id, ctx) => ANSWERS[id]?.(ctx) ?? null;
