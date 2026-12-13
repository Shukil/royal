// טקסטים לבדיקת תוקף הדרכון (השרת מחשב את המצב: utils/passport.js).
// "2028-02" -> "02/2028"
export const monthText = (month) => {
  const m = /^(\d{4})-(\d{2})$/.exec(String(month || ''));
  return m ? `${m[2]}/${m[1]}` : '';
};

// מה לכתוב לאדם עצמו על הדרכון שלו
export const passportMessage = ({ status, neededMonth } = {}) => {
  const until = monthText(neededMonth);
  if (status === 'ok') return { tone: 'ok', text: until ? `הדרכון בתוקף מספיק זמן (צריך עד ${until} לפחות).` : 'הדרכון בתוקף.' };
  if (status === 'renew') {
    return { tone: 'warn', text: `הדרכון צריך להיות בתוקף עד ${until} לפחות, 6 חודשים אחרי הטיול. כדאי לחדש אותו לפני הטיול.` };
  }
  if (status === 'missing') return { tone: 'info', text: 'מתי הדרכון שלך פג? רק חודש ושנה, בלי מספר דרכון.' };
  return null;
};

// השורה בדף "מי מוכן לטיול" של המנהלים
export const passportMark = ({ passport, passportExpiry }) => {
  if (passport === 'ok') return { ok: true, text: 'דרכון בתוקף' };
  if (passport === 'renew') return { ok: false, text: `צריך לחדש דרכון (פג ב-${monthText(passportExpiry)})` };
  if (passport === 'missing') return { ok: false, text: 'לא מילא/ה תוקף דרכון' };
  return null;
};
