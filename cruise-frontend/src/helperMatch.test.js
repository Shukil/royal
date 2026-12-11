import { describe, expect, it } from 'vitest';
import { KEYWORDS, matchMessage, normalize } from './helperMatch';
import { QUESTIONS } from './tripHelper';

const idOf = (text) => {
  const r = matchMessage(text);
  return r.kind === 'answer' ? r.id : r.kind;
};

describe('normalize', () => {
  it('בלי ניקוד, פיסוק, גרשיים ואותיות סופיות', () => {
    expect(normalize('  מה הלו״ז?! ')).toBe('מה הלוז');
    expect(normalize("צ'ק-ליסט")).toBe('צק ליסט');
    expect(normalize('שָׁלוֹם')).toBe('שלומ');
    expect(normalize('All Aboard!!')).toBe('all aboard');
  });
});

describe('מילות המפתח', () => {
  it('לכל שאלה יש מילות מפתח', () => {
    for (const q of QUESTIONS) expect(KEYWORDS[q.id]?.strong?.length, q.id).toBeGreaterThan(0);
  });

  it('התווית של כל כפתור, כשכותבים אותה, מביאה את התשובה שלו', () => {
    for (const q of QUESTIONS) expect(idOf(q.label), q.label).toBe(q.id);
  });
});

describe('שאלות שכותבים בחופשיות', () => {
  const cases = {
    today: ['מה יש היום?', 'איפה אנחנו היום', 'מה קורה היום'],
    tomorrow: ['ומה מחר?', 'לאן מגיעים מחר'],
    countdown: ['כמה ימים נשארו לטיול?', 'עוד כמה זמן לטיול', 'מתי מתחיל הטיול'],
    shipClock: ['מה השעה בספינה', 'כמה השעה עכשיו בארץ?', 'שעון הספינה'],
    clockChanges: ['מתי מזיזים את השעון?', 'יש הפרש שעות מישראל?', 'צריך להזיז שעון?'],
    weather: ['יהיה חם?', 'מה מזג האוויר', 'יורד גשם בסנטוריני?', 'לקחת סוודר?'],
    boardBy: ['מתי צריך לחזור לספינה', 'עד מתי חוזרים?', 'באיזו שעה מפליגים', 'all aboard'],
    meeting: ['איפה נקודת המפגש', 'איפה נפגשים?'],
    aboard: ['מי כבר חזר?', 'מי עוד לא עלה', 'כולם חזרו?'],
    getOff: ['איך מגיעים לעיר מהנמל', 'יש אוטובוס?', 'איפה הרכבל'],
    sights: ['מה כדאי לראות פה', 'יש המלצות?', 'מה לעשות בקושאדסי'],
    money: ['איזה מטבע יש בטורקיה', 'צריך מזומן?', 'משלמים ביורו?'],
    phrases: ['איך אומרים תודה ביוונית', 'כמה מילים בטורקית'],
    nextEvent: ['מה הבא?', 'מה אחר כך'],
    myDay: ['מה בלו״ז שלי', 'מה יש לי בלוז', 'לוח זמנים'],
    plan: ['מה התוכנית', 'מה מתוכנן', 'מה התכנית להיום'],
    tasks: ['מה המשימות שלי', 'מה צריך לעשות לפני הטיול?', 'משימות פתוחות'],
    packing: ['מה חסר לי לארוז', 'הצ׳קליסט שלי', 'מה עוד לארוז?'],
    cabinTasks: ['צ׳ק ליסט חדר', 'משימות החדר'],
    flight: ['מתי הטיסה', 'באיזו שעה ההמראה?', 'מתי טסים לרומא'],
    cabin: ['מה מספר החדר שלי', 'באיזה סיפון אנחנו'],
    familyPhones: ['מה הטלפונים של המשפחה', 'מספרי טלפון של אבא ואמא', 'אנשי קשר'],
    sos: ['מספר חירום', 'איך מתקשרים למשטרה?', 'צריך אמבולנס', 'איפה השגרירות', '112'],
    muster: ['איפה תחנת ההתכנסות', 'מתי תרגיל הבטיחות?', 'muster station', 'איפה חגורות ההצלה'],
    missedShip: ['פספסנו את הספינה!!', 'אנחנו מאחרים לספינה', 'איחרנו'],
    lost: ['הילד הלך לאיבוד', 'אבא לא עונה', 'לא מוצאים את סבתא'],
    passport: ['איבדתי את הדרכון', 'גנבו לי את הדרכון', 'הדרכון נגנב'],
    medical: ['צריך רופא', 'הילדה חולה', 'יש לי מחלת ים', 'מישהו נפצע'],
    callShip: ['איך הסבתא יכולה להתקשר לספינה מהארץ', 'יש וויפי?', 'יש אינטרנט בספינה'],
    beforeAshore: ['מה לקחת לחוף?', 'מה להביא כשיורדים'],
  };

  for (const [id, texts] of Object.entries(cases)) {
    it(id, () => {
      for (const text of texts) expect(idOf(text), text).toBe(id);
    });
  }
});

describe('כתיב, פיסוק ושגיאות הקלדה', () => {
  it('כתיב מלא וחסר', () => {
    expect(idOf('מה התכנית')).toBe('plan');
    expect(idOf('מה התוכנית')).toBe('plan');
  });

  it('עם ובלי פיסוק וגרשיים', () => {
    expect(idOf('מה בלוז שלי')).toBe('myDay');
    expect(idOf('מה בלו"ז שלי???')).toBe('myDay');
    expect(idOf('מה, בלו׳׳ז שלי')).toBe('myDay');
  });

  it('שגיאת הקלדה אחת במילה ארוכה', () => {
    expect(idOf('מספרי חרום')).toBe('sos');
    expect(idOf('משימוט')).toBe('tasks');
    expect(idOf('נקודת מיפגש')).toBe('meeting');
  });

  it('אותיות שימוש בתחילת מילה', () => {
    expect(idOf('והדרכון?')).toBe('passport');
    expect(idOf('בטיסה')).toBe('flight');
  });
});

describe('הודעות שאינן שאלה', () => {
  it('תודה ושלום', () => {
    expect(matchMessage('תודה!').kind).toBe('thanks');
    expect(matchMessage('תודה רבה').kind).toBe('thanks');
    expect(matchMessage('היי').kind).toBe('hello');
    expect(matchMessage('   ').kind).toBe('empty');
  });

  it('כשלא מצאנו כלום', () => {
    expect(matchMessage('אבטיח כחול')).toEqual({ kind: 'none', ids: [] });
  });

  it('מילה חלשה לבד: הצעות ולא תשובה', () => {
    const r = matchMessage('ספינה');
    expect(r.kind).toBe('none');
    expect(r.ids).toContain('boardBy');
  });

  it('שתי שאלות באותה מידה: שואלים למה התכוונו', () => {
    const r = matchMessage('טיסה לחדר');
    expect(r.kind).toBe('choose');
    expect(r.ids).toEqual(expect.arrayContaining(['flight', 'cabin']));
  });
});
