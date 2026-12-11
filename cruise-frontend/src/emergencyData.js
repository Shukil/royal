// מספרי החירום והנציגויות של הטיול, במקום אחד: דף החירום (Emergency.jsx) ו"שאלות מהירות" (tripHelper.js)
// קוראים מכאן, כך שמספר שמשתנה מתעדכן בשניהם.
// המספרים נבדקו מול דפי "צרו קשר" הרשמיים של הנציגויות (embassies.gov.il), של משרד החוץ
// ודף השאלות של Royal Caribbean, ב-29.09.2026. כדאי לבדוק שוב לפני הטיסה

// משטרה, אמבולנס וכיבוי אש בכל היעדים בטיול (איטליה, יוון וטורקיה)
export const SOS_NUMBER = '112';

// משטרת יוון (לפי שגרירות ישראל באתונה, גם לתלונה על דרכון שאבד)
export const GREECE_POLICE = '100';

// חדר המצב של משרד החוץ, 24/7, לישראלים בחו"ל
export const MFA_SITUATION_ROOM = '+972 2 530 3155';

// מהבית לספינה (Royal Caribbean)
export const SHIP_FROM_HOME = { number: '+1 321 953 9003', cost: '$7.95' };

export const SHIP_NAME = 'Odyssey of the Seas';

export const missions = [
  {
    country: 'it',
    name: 'שגרירות ישראל ברומא',
    where: 'לרומא ולנאפולי',
    address: 'Via Michele Mercati 14, Roma',
    lines: [
      { label: 'מרכזייה', number: '+39 06 3619 8500' },
      { label: 'טלפון חירום', number: '+39 340 058 0062' },
    ],
  },
  {
    country: 'gr',
    name: 'שגרירות ישראל באתונה',
    where: 'לסנטוריני ולמיקונוס',
    address: 'Marathonodromon 1, Psychiko, Athens',
    lines: [
      { label: 'מרכזייה', number: '+30 210 670 5500' },
      { label: 'חירום (הודעות ווטסאפ בלבד)', number: '+30 694 427 1668', whatsapp: true },
    ],
    note: 'לפי השגרירות: אם הדרכון אבד או נגנב כשהשגרירות סגורה, מגישים תלונה במשטרה המקומית (100) ושולחים ווטסאפ למספר החירום.',
  },
  {
    country: 'tr',
    name: 'הקונסוליה הכללית באיסטנבול',
    where: 'לקושאדסי',
    address: 'Levent, Cömert Sk No:1C, Beşiktaş, İstanbul',
    lines: [
      { label: 'טלפון חירום', number: '+90 531 305 97 88' },
      { label: 'כללי', number: '+90 212 317 65 00' },
      { label: 'חירום, שגרירות אנקרה', number: '+90 532 305 97 88' },
    ],
    note: 'השגרירות באנקרה סגורה לשירותים קונסולריים. משרד החוץ מזהיר שבטורקיה עלול להיות קושי במתן סיוע.',
  },
];

export const missionFor = (country) => missions.find((m) => m.country === country) || null;
