// בדיקת תוקף דרכון: כל אחד שומר רק את החודש והשנה שבהם הדרכון שלו פג (YYYY-MM).
// מספר דרכון לא נשמר אף פעם. דרכון צריך להיות בתוקף לפחות 6 חודשים אחרי היום האחרון של הטיול,
// והוא בתוקף עד סוף החודש שרשום בו. בטיול בארץ (kind: land) לא צריך דרכון
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTHS_AFTER = 6;

const validMonth = (value) => {
  const m = MONTH_RE.exec(String(value || ''));
  return Boolean(m) && Number(m[1]) >= 2000 && Number(m[1]) <= 2100;
};

const needsPassport = (trip) => trip?.kind !== 'land';

// החודש שעד סופו הדרכון צריך להיות בתוקף (YYYY-MM), או null כשאין ימים בטיול
const neededMonth = (trip) => {
  const last = trip?.days?.at(-1)?.date;
  if (!last) return null;
  const [y, m] = last.split('-').map(Number);
  const total = y * 12 + (m - 1) + MONTHS_AFTER;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
};

// 'not-needed' | 'missing' | 'renew' | 'ok'
const passportStatus = (expiry, trip) => {
  if (!needsPassport(trip)) return 'not-needed';
  if (!validMonth(expiry)) return 'missing';
  const needed = neededMonth(trip);
  if (!needed) return 'ok';
  return expiry >= needed ? 'ok' : 'renew';
};

module.exports = { validMonth, needsPassport, neededMonth, passportStatus, MONTHS_AFTER };
