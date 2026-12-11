import { SHIP_FROM_HOME, SHIP_NAME, GREECE_POLICE, MFA_SITUATION_ROOM, SOS_NUMBER, missions } from './emergencyData';
import { tripDays } from './tripDays';
import { fullDate, shortDate } from './tripSchedule';

// הדף לגיבוי בהדפסה (PrintBackup.jsx): כל מה שצריך אם הטלפון נגמר, נגנב או אין בו קליטה, על דף A4 אחד.
// כאן רק סידור הנתונים, בלי מסך, כדי שאפשר לבדוק אותו (printSheet.test.js).
// רק הפרטים של המשתמש עצמו: החדר שלו ומי בו, הטיסות של המשפחה שלו, והפרטים של המשפחה שלו מדף "פרטים לצ׳אט"

// השעות של כל יום: נמל (הגעה–הפלגה), יום בים, עלייה או ירידה
const hoursOf = (d) => {
  if (d.sea) return 'יום בים';
  if (d.embark) return `הפלגה ${d.depart}`;
  if (d.arrive && d.depart) return `${d.arrive}–${d.depart}`;
  if (d.arrive) return `עגינה ${d.arrive}`;
  return '';
};

export const sheetDays = (days = tripDays) => days.map((d) => ({
  id: d.id,
  date: shortDate(d.date),
  weekday: d.weekday,
  place: d.place,
  hours: hoursOf(d),
  // ביום העלייה זו סגירת הצ׳ק-אין, בנמלים החזרה לספינה (לפי שעון הספינה)
  boardBy: d.boardBy || '',
  boardLabel: d.embark ? 'צ׳ק-אין עד' : 'על הספינה עד',
  // ימי נמל: שורה ריקה לכתוב ביד את נקודת המפגש שנקבעת באותו בוקר
  meetingLine: Boolean(d.boardBy && !d.embark),
}));

// הטיסות של המשפחה שלי בלבד (אירועים קבועים בלו״ז, routes/events.js)
export const myFlights = (events, user) => (events || [])
  .filter((e) => e.isFlight && (!user?.family || e.family === user.family))
  .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
  .map((e) => ({ title: e.title, date: fullDate(e.date), time: e.time || '', note: e.location || '' }));

// החדר שלי ומי גר בו
export const myCabin = (user) => {
  const number = user?.cabinNumber;
  if (!number || !/^\d+$/.test(number)) return null;
  return { number, guests: user.cabinGuests || [] };
};

// מספרי טלפון: קודם מה שמנהלים מילאו (ספינה, ביטוח, המשפחה), ואז החירום הקבוע
export const contactLines = (info) => {
  const lines = [];
  if (info?.shipEmergency) lines.push({ label: 'חירום בספינה', number: info.shipEmergency });
  lines.push({ label: `לספינה מהבית (${SHIP_FROM_HOME.cost} לדקה)`, number: SHIP_FROM_HOME.number });
  if (info?.family?.insuranceLine) lines.push({ label: 'מוקד ביטוח הנסיעות', number: info.family.insuranceLine });
  for (const p of info?.family?.phones || []) lines.push({ label: p.name, number: p.number });
  return lines;
};

export const emergencyLines = () => [
  { label: 'משטרה, אמבולנס, כיבוי (איטליה, יוון, טורקיה)', number: SOS_NUMBER },
  { label: 'משטרת יוון', number: GREECE_POLICE },
  { label: 'חדר המצב של משרד החוץ (24/7)', number: MFA_SITUATION_ROOM },
  ...missions.map((m) => ({ label: `${m.name}: ${m.lines[0].label}`, number: m.lines[0].number })),
  ...missions
    .map((m) => ({ m, line: m.lines.find((l, i) => i > 0 && /חירום/.test(l.label)) }))
    .filter((x) => x.line)
    .map(({ m, line }) => ({ label: `${m.name}: ${line.label}`, number: line.number })),
];

// סוכני הנמל שמנהלים מילאו, לפי שם הנמל
export const portAgentLines = (info, days = tripDays) => Object.entries(info?.portAgents || {})
  .map(([id, number]) => ({ label: `סוכן הנמל, ${days.find((d) => d.id === id)?.place || id}`, number }));

export const buildSheet = ({ user, info, events }) => ({
  ship: SHIP_NAME,
  name: user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '',
  cabin: myCabin(user),
  muster: info?.musterStation || '',
  days: sheetDays(),
  flights: myFlights(events, user),
  contacts: [...contactLines(info), ...portAgentLines(info)],
  emergency: emergencyLines(),
});
