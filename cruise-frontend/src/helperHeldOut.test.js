import { describe, expect, it } from 'vitest';
import { matchMessage } from './helperMatch';
import { at, tripDays } from './tripDays';

// כמו ב-helperPhrasings.test.js: יום סנטוריני בעשר בבוקר, כך ש"מחר" הוא קושאדסי
const NOW = at(tripDays.find((d) => d.id === 'santorini'), '10:00');
const resultOf = (text) => {
  const r = matchMessage(text, { now: NOW });
  if (r.kind !== 'answer') return r.kind;
  return r.dayId ? `${r.id}@${r.dayId}` : r.id;
};

// סבב חמישי: ניסוחים חדשים. מהסבב השני והלאה, בכל סבב כתבתי 60 ניסוחים שהצ׳אט לא ראה, מדדתי פעם אחת,
// ורק אחר כך תיקנתי את סוגי הטעויות שהתגלו. התוצאה במדידה הראשונה, לפני תיקון:
//   סבב 2: 72%   סבב 3: 62%   סבב 4: 68%   סבב 5 (הקובץ הזה): 55%
// סבבים 2 עד 4 נמצאים ב-helperPhrasings.test.js. אחרי התיקונים הקובץ הזה משמש כשמירה מפני נסיגה:
// לא כולם חייבים לעבור, אבל אחוז ההצלחה צריך להישאר גבוה.
const HELD_OUT = [
  ['מה מתוכנן לנו היום בסך הכל', 'plan'],
  ['איפה נהיה ביום ראשון', 'today@disembark'],
  ['מה יש לעשות על הספינה ביום בים', 'today@sea-2'],
  ['מתי אנחנו צריכים לחזור מהחוף היום', 'boardBy'],
  ['עד איזה שעה מותר להסתובב במיקונוס', 'boardBy@mykonos'],
  ['איפה אמרנו שנפגשים', 'meeting'],
  ['מישהו מהמשפחה עוד בחוץ?', 'aboard'],
  ['יש אוטובוס מהנמל לאפסוס?', 'getOff@kusadasi'],
  ['כמה זמן הליכה מהנמל לעיר', 'getOff'],
  ['מה רואים בנאפולי ביום אחד', 'sights@naples'],
  ['איזה חוף הכי יפה בסנטוריני', 'sights@santorini'],
  ['מקבלים שם יורו?', 'money'],
  ['כמה עולה קפה ביוון', 'money@santorini'],
  ['איך אומרים מים בטורקית', 'phrases@kusadasi'],
  ['מה זה תודה ביוונית', 'phrases@santorini'],
  ['מה הדבר הבא שיש לנו', 'nextEvent'],
  ['באיזו שעה ארוחת הערב', 'nextEvent'],
  ['מה רשום ביומן שלי למחר', 'myDay@kusadasi'],
  ['אפשר לראות את התוכנית של קושאדסי', 'plan@kusadasi'],
  ['מה המשימה הבאה שלי', 'tasks'],
  ['יש משהו שאני צריך לעשות?', 'tasks'],
  ['מה חסר לי עוד באריזה', 'packing'],
  ['לארוז מטען לטלפון?', 'packing'],
  ['מה נשאר לסדר בחדר', 'cabinTasks'],
  ['מתי יוצאים לשדה', 'flight'],
  ['באיזה טרמינל', 'flight'],
  ['מי איתי בחדר', 'cabin'],
  ['איזה מספר החדר של המשפחה', 'cabin'],
  ['מתי זה מתחיל כבר', 'countdown'],
  ['איזה שעה זה בארץ עכשיו', 'shipClock'],
  ['השעון בספינה שונה מהטלפון?', 'shipClock'],
  ['מתי עוברים לשעון של יוון', 'clockChanges'],
  ['צריך מטריה מחר?', 'weather@kusadasi'],
  ['כמה מעלות יהיה ברומא', 'weather@rome-1'],
  ['מה מספר הטלפון של המשטרה', 'sos'],
  ['יש פה מספר למקרה חירום?', 'sos'],
  ['מה עושים אם השגרירות סגורה', 'sos'],
  ['נראה לי שנאחר לספינה', 'missedShip'],
  ['המונית תקועה ואנחנו לא נגיע בזמן', 'missedShip'],
  ['הילד לא פה', 'lost'],
  ['איבדנו את סבא בשוק', 'lost'],
  ['הארנק שלי נעלם', 'passport'],
  ['כייסו לי את התיק', 'passport'],
  ['יש לי חום וצמרמורת', 'medical'],
  ['אבא החליק ונפגע ברגל', 'medical'],
  ['צריך פלסטר', 'medical'],
  ['איך אבא בארץ יתקשר אלינו', 'callShip'],
  ['יש חבילת אינטרנט בספינה', 'callShip'],
  ['מה צריך לקחת כשיורדים מהספינה', 'beforeAshore'],
  ['להביא את הכרטיס של הספינה?', 'beforeAshore'],
  ['היי, מה קורה איתך', 'howAreYou'],
  ['אתה אמיתי או מחשב?', 'ai'],
  ['מי בנה אותך', 'who'],
  ['תודה, אתה תותח', 'thanks'],
  ['אני הולך לישון, לילה טוב', 'bye'],
  ['what should we do in santorini', 'sights@santorini'],
  ['when do we board', 'boardBy'],
  ['police number', 'sos'],
  ['is it hot tomorrow', 'weather@kusadasi'],
  ['taxi from the port', 'getOff'],
];

describe('סבב חמישי של ניסוחים חדשים', () => {
  const misses = HELD_OUT.filter(([text, want]) => resultOf(text) !== want);
  const rate = Math.round((100 * (HELD_OUT.length - misses.length)) / HELD_OUT.length);

  it(`לפחות 85% מבינים נכון (עכשיו ${rate}%, ${HELD_OUT.length - misses.length} מתוך ${HELD_OUT.length})`, () => {
    expect(rate, misses.map(([text, want]) => `${text} → ${resultOf(text)} (צריך ${want})`).join('\n')).toBeGreaterThanOrEqual(85);
  });
});
