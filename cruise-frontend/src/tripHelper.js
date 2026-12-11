import { at, clockAt, findTripDay, tripDays, tzMinutes } from './tripDays';
import { formatDay } from './eventTypes';
import { deckOf, findCabin } from './cabins';

// "שאלות מהירות": כפתורים לשאלות הנפוצות בטיול, והתשובות נבנות מהנתונים שכבר יש באתר:
// ימי הטיול (tripDays.js), שעון הספינה מהשרת, הלו״ז של המשתמש המחובר ופרטי החדר שלו.
// אין כאן בינה מלאכותית ושום דבר לא נשלח החוצה. כל תשובה היא { title, lines, link }

export const QUESTIONS = [
  { id: 'today', emoji: '📍', label: 'מה היום?' },
  { id: 'tomorrow', emoji: '🗓️', label: 'מה מחר?' },
  { id: 'boardBy', emoji: '⚓', label: 'מתי חוזרים לספינה?' },
  { id: 'shipClock', emoji: '🕐', label: 'מה השעה בספינה?' },
  { id: 'nextEvent', emoji: '📅', label: 'מה הבא בלו״ז שלי?' },
  { id: 'cabin', emoji: '🛏️', label: 'איפה החדר שלי?' },
];

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const CRUISE_START = '2027-08-15';
// אירועים בלו״ז שלא נופלים על יום בטיול (למשל מפגש לפני הטיסה) הם בשעון ישראל, שבקיץ הוא ‎+03:00
const ISRAEL_SUMMER = '+03:00';

const first = tripDays[0];
const last = tripDays[tripDays.length - 1];

// "2027-08-17" -> "17.08"
const ddmm = (date) => date.split('-').reverse().slice(0, 2).join('.');
const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const plusMinutes = (t, minutes) => {
  const total = (((toMinutes(t) + minutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
const hoursText = (h) => (Math.abs(h) === 1 ? 'שעה' : Math.abs(h) === 2 ? 'שעתיים' : `${Math.abs(h)} שעות`);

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

// התאריך (YYYY-MM-DD) והשעה (HH:MM) עכשיו באזור זמן מסוים
const dateIn = (now, timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const israelClock = (now) =>
  new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);

const nextDate = (date) => new Date(Date.parse(`${date}T12:00:00Z`) + DAY).toISOString().slice(0, 10);

// איפה אנחנו בטיול: לפני, באחד הימים (עם היום שאחריו), או אחרי
export const tripPhase = (now) => {
  if (now < at(first, '00:00')) return { phase: 'before' };
  const found = findTripDay(now);
  if (found) return { phase: 'during', ...found };
  return { phase: 'after' };
};

const placeLine = (d) => `${d.weekday} ${ddmm(d.date)} · ${d.place}`;

// שעות הספינה של יום אחד, במשפט
const shipTimesLine = (d) => {
  if (d.sea) return 'יום בים, הספינה לא עוגנת.';
  if (d.arrive && d.depart) return `הספינה בנמל ${d.arrive}–${d.depart}.`;
  if (d.depart) return `ההפלגה יוצאת ב-${d.depart}.`;
  if (d.arrive) return `הספינה מגיעה ב-${d.arrive}.`;
  return null;
};

const boardByLine = (d) =>
  d.boardBy ? `${d.boardVerb || 'חוזרים'} לספינה עד ${d.boardBy}${d.boardByLabel ? ` (${d.boardByLabel})` : ''}.` : null;

// מתי האירוע מתחיל ונגמר (ms), לפי אזור הזמן של אותו יום בטיול
const eventSpan = (ev) => {
  const tz = tripDays.find((d) => d.date === ev.date)?.tz || ISRAEL_SUMMER;
  const start = Date.parse(`${ev.date}T${ev.allDay ? '00:00' : ev.time}:00${tz}`);
  let end = start + HOUR;
  if (ev.allDay) end = start + DAY;
  else if (ev.endTime) end = Date.parse(`${ev.date}T${ev.endTime}:00${tz}`);
  return { start, end };
};

const eventWhen = (ev) => (ev.allDay ? 'כל היום' : ev.endTime ? `${ev.time}–${ev.endTime}` : ev.time);

// האירועים בלו״ז של המשתמש ביום מסוים, בלי מה שסימן שלא מגיע
const eventsOn = (events, date) =>
  (events || []).filter((ev) => ev.date === date && ev.myRsvp !== 'no');

const eventsCountLine = (events, date, when) => {
  if (!events) return null;
  const n = eventsOn(events, date).length;
  if (!n) return `אין אירועים בלו״ז שלך ${when}.`;
  return n === 1 ? `יש אירוע אחד בלו״ז שלך ${when}.` : `יש ${n} אירועים בלו״ז שלך ${when}.`;
};

const tripOver = {
  title: 'הטיול נגמר',
  lines: [`חזרנו מהטיול ב-${ddmm(last.date)}. מקווים שנהניתם!`],
  link: { to: '/schedule', label: 'ללו״ז המלא' },
};

const beforeTripLine = (now) => {
  const days = Math.ceil((at(first, '00:00') - now) / DAY);
  return `הטיול מתחיל ב${first.weekday} ${ddmm(first.date)} ב${first.place}${days > 1 ? `, בעוד ${days} ימים` : ''}.`;
};

const describeDay = (d, events, when) =>
  [d.kicker, shipTimesLine(d), boardByLine(d), d.note, eventsCountLine(events, d.date, when)].filter(Boolean);

const answerToday = ({ now, events }) => {
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  if (trip.phase === 'before') {
    return {
      title: 'עוד לא בטיול',
      lines: [beforeTripLine(now), eventsCountLine(events, dateIn(now, 'Asia/Jerusalem'), 'היום')].filter(Boolean),
      link: { to: '/itinerary', label: 'למסלול' },
    };
  }
  return {
    title: placeLine(trip.day),
    lines: describeDay(trip.day, events, 'היום'),
    link: { to: trip.day.guide.to, label: trip.day.guide.label },
  };
};

const answerTomorrow = ({ now, events }) => {
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  if (trip.phase === 'during' && !trip.next) {
    return { title: 'מחר כבר בבית', lines: ['היום היום האחרון של הטיול. מחר כבר לא בטיול.'], link: null };
  }
  const tomorrow = trip.phase === 'during'
    ? trip.next
    : tripDays.find((d) => d.date === nextDate(dateIn(now, 'Asia/Jerusalem')));
  if (!tomorrow) {
    return {
      title: 'מחר עוד לא בטיול',
      lines: [beforeTripLine(now), eventsCountLine(events, nextDate(dateIn(now, 'Asia/Jerusalem')), 'מחר')].filter(Boolean),
      link: { to: '/itinerary', label: 'למסלול' },
    };
  }
  const lines = describeDay(tomorrow, events, 'מחר');
  if (trip.phase === 'during' && trip.next.tz !== trip.day.tz) {
    const h = (tzMinutes(trip.next.tz) - tzMinutes(trip.day.tz)) / 60;
    lines.push(`הלילה מזיזים את השעון ${hoursText(h)} ${h > 0 ? 'קדימה' : 'אחורה'}.`);
  }
  return {
    title: `מחר: ${placeLine(tomorrow)}`,
    lines,
    link: { to: tomorrow.guide.to, label: tomorrow.guide.label },
  };
};

// היום הבא (אחרי יום מסוים) שבו צריך לחזור לספינה עד שעה מסוימת
const nextBoardDay = (afterDate) => tripDays.find((d) => d.boardBy && d.date > afterDate);

const nextBoardLine = (d) =>
  d ? `הבא בתור: ${d.weekday} ${ddmm(d.date)} ב${d.place}. ${boardByLine(d)}` : 'אין עוד ימים שבהם חוזרים לספינה.';

// השעה בשעון הספינה, אם הספינה לא לפי השעה המקומית
const shipShiftLine = (d, time, shipDays) => {
  const shift = d.date >= CRUISE_START ? shipDays?.[d.date]?.shift || 0 : 0;
  if (!shift) return null;
  return `שעון הספינה היום ${hoursText(shift)} ${shift > 0 ? 'קדימה' : 'אחורה'} מהשעה המקומית, אז בשעון הספינה זה ${plusMinutes(time, shift * 60)}. השעה הקובעת היא זו שבתוכנייה היומית.`;
};

const answerBoardBy = ({ now, shipDays }) => {
  const trip = tripPhase(now);
  if (trip.phase === 'after') return tripOver;
  const link = { to: '/itinerary', label: 'לכל שעות ההפלגה' };
  if (trip.phase === 'before') {
    return { title: 'עוד לא עלינו לספינה', lines: [beforeTripLine(now), nextBoardLine(nextBoardDay(''))], link };
  }

  const d = trip.day;
  if (!d.boardBy) {
    let why = 'היום לא יורדים מהספינה.';
    if (d.date < CRUISE_START) why = 'עוד לא עלינו לספינה.';
    else if (d.sea) why = 'היום יום בים, לא יורדים מהספינה.';
    else if (!trip.next) why = 'היום יורדים מהספינה בסוף ההפלגה.';
    return { title: 'היום אין שעת חזרה לספינה', lines: [why, nextBoardLine(nextBoardDay(d.date))], link };
  }

  const verb = d.boardVerb || 'חוזרים';
  const boardBy = at(d, d.boardBy);
  const depart = at(d, d.depart);
  if (now < boardBy) {
    const lines = [`נותרו ${formatLeft(boardBy - now)}. ההפלגה יוצאת ב-${d.depart}.`];
    if (d.planMargin) {
      lines.push(`כדאי להתחיל לחזור לפחות ${d.planMargin} דקות לפני, בגלל ${d.planMarginWhy}.`);
    }
    lines.push(shipShiftLine(d, d.boardBy, shipDays));
    return { title: `היום ${verb} לספינה עד ${d.boardBy}`, lines: lines.filter(Boolean), link };
  }
  if (now < depart) {
    return {
      title: 'כולם צריכים להיות כבר על הספינה',
      lines: [`השעה ${d.boardBy} כבר עברה, וההפלגה יוצאת ב-${d.depart}.`],
      link,
    };
  }
  return {
    title: `הפלגנו מ${d.place}`,
    lines: [`הספינה יצאה ב-${d.depart}.`, nextBoardLine(nextBoardDay(d.date))],
    link,
  };
};

const answerShipClock = ({ now, shipDays }) => {
  const trip = tripPhase(now);
  const israel = `בישראל: ${israelClock(now)}`;
  if (trip.phase !== 'during' || trip.day.date < CRUISE_START) {
    return {
      title: 'עוד לא על הספינה',
      lines: [
        trip.phase === 'during' ? `השעה כאן ב${trip.day.place}: ${clockAt(now, trip.day.tz)}.` : null,
        `${israel}.`,
        trip.phase === 'after'
          ? 'שעון הספינה היה רלוונטי רק בימי ההפלגה.'
          : `שעון הספינה יופיע כאן בימי ההפלגה (${ddmm(CRUISE_START)}–${ddmm(last.date)}).`,
      ].filter(Boolean),
      link: null,
    };
  }

  const d = trip.day;
  const ship = shipDays?.[d.date];
  const shift = ship?.shift || 0;
  const local = clockAt(now, d.tz);
  const lines = [];
  if (!d.sea) lines.push(`השעה המקומית ב${d.place}: ${local}.`);
  lines.push(`${israel}.`);
  lines.push(shift
    ? `הספינה ${hoursText(shift)} ${shift > 0 ? 'קדימה' : 'אחורה'} מהשעה המקומית. השעות בתוכנייה היומית הן לפי שעון הספינה.`
    : 'שעון הספינה היום כמו השעה המקומית.');
  if (!shipDays) lines.push('לא הצלחנו לבדוק אם שעון הספינה עודכן, אז זו השעה לפי לוח ההפלגות.');
  if (trip.next && trip.next.tz !== d.tz) {
    const h = (tzMinutes(trip.next.tz) - tzMinutes(d.tz)) / 60;
    lines.push(`הלילה מזיזים את השעון ${hoursText(h)} ${h > 0 ? 'קדימה' : 'אחורה'}.`);
  }
  return { title: `בספינה עכשיו ${clockAt(now + shift * HOUR, d.tz)}`, lines, link: { to: '/', label: 'למסך היום' } };
};

const answerNextEvent = ({ now, events, eventsStatus }) => {
  const link = { to: '/schedule', label: 'ללו״ז המלא' };
  if (eventsStatus === 'loading') return { title: 'הלו״ז נטען', lines: ['עוד רגע. נסו שוב בעוד כמה שניות.'], link };
  if (!events) return { title: 'הלו״ז לא נטען', lines: ['לא הצלחנו לטעון את הלו״ז שלך כרגע.'], link };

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

const answerCabin = ({ user }) => {
  const cabin = findCabin(user);
  const link = { to: '/cabin', label: 'לפרטי החדר' };
  if (!cabin) {
    return { title: 'עדיין לא שויכת לחדר', lines: ['כשהמארגנים ישייכו את החדרים, החדר שלך יופיע כאן.'], link };
  }
  const deck = deckOf(cabin.number);
  return {
    title: `חדר ${cabin.number}`,
    lines: [
      deck ? `בסיפון ${deck}.` : null,
      cabin.known ? `${cabin.type} (${cabin.typeEn}).` : null,
    ].filter(Boolean),
    link,
  };
};

const ANSWERS = {
  today: answerToday,
  tomorrow: answerTomorrow,
  boardBy: answerBoardBy,
  shipClock: answerShipClock,
  nextEvent: answerNextEvent,
  cabin: answerCabin,
};

// ctx: { now, events (הלו״ז של המשתמש, או null), eventsStatus, shipDays (שעון הספינה, או null), user }
export const answerQuestion = (id, ctx) => ANSWERS[id]?.(ctx) ?? null;
