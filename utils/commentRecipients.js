// מי מקבל התראה על תגובה חדשה באירוע (routes/events.js).
// באירוע לכל הטיול לא שולחים לכל המשתתפים על כל תגובה: רק למי שיצר את האירוע, למי שאישר "מגיע" או "אולי",
// למי שכבר הגיב באירוע ולמי שמגיבים לו. באירוע משפחתי, אישי או למוזמנים מסוימים, כל המוזמנים מקבלים.
// מי שכתב את התגובה לא מקבל התראה על עצמו. כל המזהים כמחרוזות
const commentRecipients = ({ type, createdBy = null, audience = [], rsvps = [], commenters = [], parentAuthor = null, author }) => {
  const ids = type === 'all'
    ? [createdBy, ...rsvps.filter((r) => r.status === 'yes' || r.status === 'maybe').map((r) => r.user), ...commenters, parentAuthor]
    : [...audience, parentAuthor];
  return [...new Set(ids.filter(Boolean).map(String))].filter((id) => id !== String(author));
};

// גוף ההתראה: השם הפרטי ותחילת התגובה
const MAX_PREVIEW = 80;
const commentPreview = (firstName, text) => {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  const short = flat.length > MAX_PREVIEW ? `${flat.slice(0, MAX_PREVIEW - 1)}…` : flat;
  return `${firstName}: ${short}`;
};

module.exports = { commentRecipients, commentPreview };
