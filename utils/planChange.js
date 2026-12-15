// מה השתנה בפריט בתוכנית היום (routes/plan.js), לגוף ההתראה למי שהצטרף אליו.
// מחזיר null כשלא השתנה שום דבר שמעניין את מי שהצטרף (למשל שמירה בלי שינוי)
const span = (i) => (i.end ? `${i.start}–${i.end}` : i.start);

const planChange = (before, after) => {
  const parts = [];
  if (before.start !== after.start || (before.end || '') !== (after.end || '')) parts.push(`השעה עכשיו ${span(after)} (במקום ${span(before)})`);
  if (before.title !== after.title) parts.push(`השם עכשיו "${after.title}"`);
  if (Boolean(before.booked) !== Boolean(after.booked)) parts.push(after.booked ? 'הוזמן ✓' : 'סומן שעוד לא הוזמן');
  const details = ['who', 'note', 'link'].some((k) => (before[k] || '') !== (after[k] || ''));
  if (details) parts.push('הפרטים עודכנו');
  return parts.length ? parts.join(' · ') : null;
};

// "17.08" מתוך "2027-08-17"
const shortDate = (date) => date.split('-').reverse().slice(0, 2).join('.');

module.exports = { planChange, shortDate };
