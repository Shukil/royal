import { MFA_SITUATION_ROOM } from './emergencyData';

// מידע החירום של טיול שאינו ההפלגה שלנו (בהפלגה המידע המלא כתוב ב-emergencyData.js ובדף החירום).
// לפי סוג הטיול: בטיול בארץ מספרי החירום בישראל, ובטיסה לחו״ל 112 וחדר המצב של משרד החוץ.
// ובנוסף המספרים שמנהלי האתר הוסיפו לטיול (מסך הטיולים, trip.emergency).
// בלי React, כדי שאפשר יהיה לבדוק (tripEmergency.test.js). משמש את דף החירום ואת הצ׳אט (tripHelper.js)

// מספרי החירום בישראל
export const ISRAEL_LINES = [
  { label: 'משטרה', number: '100' },
  { label: 'מד״א (אמבולנס)', number: '101' },
  { label: 'כבאות והצלה', number: '102' },
];

export const EU_SOS = '112';

const cleanLines = (lines) =>
  (Array.isArray(lines) ? lines : [])
    .filter((l) => l && typeof l.label === 'string' && typeof l.number === 'string' && l.number.trim())
    .map((l) => ({ label: l.label, number: l.number, whatsapp: Boolean(l.whatsapp) }));

export const tripEmergency = (trip) => {
  const abroad = trip?.kind !== 'land';
  return {
    abroad,
    // המספר הראשון שמציגים בגדול
    sos: abroad ? EU_SOS : '101',
    general: abroad
      ? [{ label: 'חירום (משטרה, אמבולנס וכיבוי אש) בכל מדינות האיחוד האירופי ובמדינות רבות נוספות', number: EU_SOS }]
      : ISRAEL_LINES,
    // לישראלים בחו״ל שנקלעו לחירום (משרד החוץ, 24/7)
    mfa: abroad ? MFA_SITUATION_ROOM : null,
    lines: cleanLines(trip?.emergency?.lines),
    note: typeof trip?.emergency?.note === 'string' ? trip.emergency.note.trim() : '',
  };
};

// שורה לצ׳אט: "המדריך: 050-1234567 (ווטסאפ)"
export const lineText = (l) => `${l.label}: ${l.number}${l.whatsapp ? ' (ווטסאפ)' : ''}`;
