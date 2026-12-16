// השורה "מה מחכה לי" של כל טיול בדף "הטיולים שלי" (MyTrips.jsx): כמה ימים נשארו עד הטיול (או שהוא עכשיו),
// כמה סקרים מחכים להצבעה שלי וכמה משימות עליי. המספרים מהשרת (routes/trips.js).
// בלי React ובלי דפדפן, כדי שאפשר יהיה לבדוק (tripWaiting.test.js)

const DAY = 24 * 60 * 60 * 1000;

// התאריך היום בישראל (YYYY-MM-DD)
export const israelToday = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const count = (n, one, many) => (n === 1 ? one : `${n} ${many}`);

// trip: { start, end, archived, waiting: { polls, tasks } }. מחזיר רשימה של קטעים קצרים, או רשימה ריקה
export const waitingParts = (trip, today = israelToday()) => {
  if (!trip || trip.archived) return [];
  const parts = [];
  if (trip.start && trip.end) {
    const days = Math.round((Date.parse(trip.start) - Date.parse(today)) / DAY);
    if (days > 1) parts.push(`עוד ${days} ימים לטיול`);
    else if (days === 1) parts.push('הטיול מתחיל מחר');
    else if (days === 0) parts.push('הטיול מתחיל היום');
    else if (today <= trip.end) parts.push('הטיול עכשיו');
  }
  const polls = trip.waiting?.polls || 0;
  const tasks = trip.waiting?.tasks || 0;
  if (polls) parts.push(`${count(polls, 'סקר אחד', 'סקרים')} ${polls === 1 ? 'מחכה' : 'מחכים'} להצבעה שלך`);
  if (tasks) parts.push(`${count(tasks, 'משימה אחת', 'משימות')} ${tasks === 1 ? 'פתוחה' : 'פתוחות'} עליך`);
  return parts;
};
