// טיסות ולינה (הדף Travel.jsx, השורה בדף הבית TravelNow.jsx והדף לגיבוי בהדפסה): מה שקורה היום,
// איפה ישנים הלילה ומה הבא, ושורת טקסט קצרה לכל טיסה ולינה.
// בלי React ובלי דפדפן, כדי שאפשר יהיה לבדוק (travel.test.js)

const short = (date) => date.split('-').reverse().slice(0, 2).join('.');

// "אל על LY381 · תל אביב ← רומא · 11.08 06:30–09:45"
export const travelLine = (item) => {
  if (item.kind === 'stay') {
    const nights = `${short(item.date)}–${short(item.endDate)}`;
    return [item.title, item.address, nights].filter(Boolean).join(' · ');
  }
  const route = item.from || item.to ? `${item.from || '?'} ← ${item.to || '?'}` : '';
  const times = [item.time, item.endTime].filter(Boolean).join('–');
  const when = [short(item.date), times].filter(Boolean).join(' ');
  return [item.title, route, when].filter(Boolean).join(' · ');
};

// לינה שהלילה של date בתוכה (מהכניסה עד הלילה שלפני היציאה)
const sleepsOn = (item, date) => item.kind === 'stay' && item.date <= date && date < item.endDate;

// מה רלוונטי לי היום: טיסות של היום, איפה ישנים הלילה, ומה הבא (טיסה או לינה שעוד לא התחילו).
// items: רק של המשפחה שלי (mine), ממוינים לפי תאריך ושעה כמו מהשרת
export const travelNow = (items, today) => {
  const mine = (items || []).filter((i) => i.mine);
  const flights = mine.filter((i) => i.kind === 'flight' && i.date === today);
  const tonight = mine.find((i) => sleepsOn(i, today)) || null;
  const next = mine.find((i) => i.date > today) || null;
  return { flights, tonight, next };
};

// "בעוד 3 ימים", "מחר"
export const inDays = (date, today) => {
  const days = Math.round((Date.parse(date) - Date.parse(today)) / (24 * 60 * 60 * 1000));
  if (days === 1) return 'מחר';
  if (days === 2) return 'מחרתיים';
  return `בעוד ${days} ימים`;
};

// הטיסה לטיימר בדף הבית (Countdown.jsx): מהטיסות של המשפחה שלי ב"טיסות ולינה", האחרונה
// שממריאה עד יום העלייה לאונייה, כלומר הטיסה שמביאה אותנו להפלגה (בטיסה עם עצירה: הקטע האחרון).
// בלי טיסה כזו: null, והטיימר נשאר על הטיסה מהלו"ז
export const countdownFlight = (items, embarkDate) => {
  const flights = (items || []).filter((i) => i.mine && i.kind === 'flight' && i.date <= embarkDate);
  return flights.at(-1) || null;
};
