import { describe, expect, it } from 'vitest';
import { at, tripDays } from './tripDays';
import { firstDay, lastDay } from './tripSchedule';
import { GROUPS, QUESTIONS, answerForecast, answerHolidays, answerQuestion, formatLeft, groupsFor, portDayDate, tripPhase } from './tripHelper';
import { GREECE_POLICE, MFA_SITUATION_ROOM, SHIP_FROM_HOME, SOS_NUMBER, missions } from './emergencyData';

const MINUTE = 60 * 1000;
const day = (date) => tripDays.find((d) => d.date === date);
const nowAt = (date, time) => at(day(date), time);
const ready = (value) => ({ status: 'ready', value });
const text = (answer) => [answer.title, ...answer.lines].join('\n');

const BEFORE = Date.parse('2026-12-11T12:00:00+02:00');
const AFTER = Date.parse('2027-09-01T12:00:00+03:00');
const SANTORINI = '2027-08-17';
const MYKONOS = '2027-08-19';

const ME = 'u-me';
const user = { firstName: 'שוקי', family: 'levi', cabinNumber: '9254', cabinTypes: { 9254: 'balcony' } };

// נתונים לדוגמה כמו שהשרת מחזיר למשתמש המחובר
const sample = () => ({
  events: ready([
    { id: 'f1', title: 'טיסה · ELAL LY381', date: firstDay.date, time: '06:00', endTime: '09:00', isFlight: true, family: 'levi' },
    { id: 'f2', title: 'טיסה · משפחה אחרת', date: firstDay.date, time: '11:00', isFlight: true, family: 'cohen' },
    { id: 'e1', title: 'ארוחת ערב בבית האוכל', date: SANTORINI, time: '19:00', endTime: '20:30', location: 'סיפון 5' },
    { id: 'e2', title: 'שקיעה באויה', date: SANTORINI, time: '20:00', myRsvp: 'no' },
  ]),
  shipClock: ready({ [MYKONOS]: { shift: 1 } }),
  plan: ready({
    days: [],
    items: [
      { id: 'p1', date: SANTORINI, start: '10:00', end: '13:00', title: 'שביל הצוק', who: 'כולם' },
      { id: 'p2', date: SANTORINI, start: '20:00', end: '22:45', title: 'ארוחה בפירה', who: '' },
    ],
  }),
  tasks: ready({
    me: ME,
    tasks: [
      { id: 't1', title: 'לחדש דרכון', due: '2026-12-01', assignee: ME, done: false },
      { id: 't2', title: 'להזמין מונית לנמל', due: '2027-01-15', assignee: null, done: false },
      { id: 't3', title: 'משימה של מישהו אחר', due: '2027-01-01', assignee: 'u-other', done: false },
      { id: 't4', title: 'משימה שנסגרה', due: '2027-01-01', assignee: ME, done: true },
    ],
  }),
  checklist: ready({ isDefault: false, items: [{ id: 'c1', text: 'דרכון', done: true }, { id: 'c2', text: 'מטען נייד', done: false }] }),
  cabinTasks: ready([{ text: 'לקנות מגנטים לדלת', assignedTo: 'שוקי', isCompleted: false }, { text: 'לבדוק כספת', isCompleted: true }]),
  portDay: ready({
    me: ME,
    meeting: { place: 'תחנת הרכבל העליונה', time: '21:00', updatedBy: 'דנה' },
    people: [
      { id: ME, name: 'שוקי לוי', family: 'levi', aboard: false },
      { id: 'u2', name: 'דנה לוי', family: 'levi', aboard: true },
      { id: 'u3', name: 'יוסי כהן', family: 'cohen', aboard: true },
      { id: 'u4', name: 'רותי כהן', family: 'cohen', aboard: false },
    ],
  }),
});

const ask = (id, now, { data = sample(), who = user } = {}) => answerQuestion(id, { now, user: who, data });

// כל הזמנים לבדיקה: לפני, פעמיים בכל יום ואחרי
const ALL_TIMES = [BEFORE, ...tripDays.flatMap((d) => [at(d, '06:00'), at(d, '23:30')]), AFTER];

describe('formatLeft', () => {
  it('דקות, שעות וימים בעברית', () => {
    expect(formatLeft(40 * MINUTE)).toBe('40 דקות');
    expect(formatLeft(60 * MINUTE)).toBe('שעה');
    expect(formatLeft(90 * MINUTE)).toBe('שעה ו-30 דקות');
    expect(formatLeft(125 * MINUTE)).toBe('שעתיים ו-5 דקות');
    expect(formatLeft(25 * 60 * MINUTE)).toBe('יום');
    expect(formatLeft(48 * 60 * MINUTE)).toBe('יומיים');
    expect(formatLeft(5 * 24 * 60 * MINUTE)).toBe('5 ימים');
  });
});

describe('tripPhase ו-portDayDate', () => {
  it('לפני, במהלך ואחרי הטיול', () => {
    expect(tripPhase(BEFORE).phase).toBe('before');
    expect(tripPhase(nowAt(SANTORINI, '12:00'))).toMatchObject({ phase: 'during', day: { date: SANTORINI } });
    expect(tripPhase(AFTER).phase).toBe('after');
  });

  it('יום נמל רק בימים שבהם חוזרים לספינה', () => {
    expect(portDayDate(nowAt(SANTORINI, '12:00'))).toBe(SANTORINI);
    expect(portDayDate(nowAt('2027-08-16', '12:00'))).toBeNull();
    expect(portDayDate(BEFORE)).toBeNull();
  });
});

describe('הקבוצות', () => {
  it('ארבע קבוצות, מזהים ייחודיים, ומקורות מוכרים', () => {
    expect(GROUPS.map((g) => g.title)).toEqual(['היום והשעון', 'הספינה והנמל', 'שלי', 'חירום']);
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    const known = ['events', 'shipClock', 'plan', 'tasks', 'checklist', 'cabinTasks', 'portDay', 'helperInfo', 'forecast', 'holidays'];
    for (const q of QUESTIONS) {
      expect(q.label, q.id).toBeTruthy();
      expect(q.needs.every((n) => known.includes(n)), q.id).toBe(true);
    }
  });
});

describe('כל השאלות', () => {
  const check = (answer, where) => {
    expect(answer.title, where).toBeTruthy();
    expect(Array.isArray(answer.lines), where).toBe(true);
    expect(text(answer), where).not.toMatch(/undefined|null|NaN|\[object/);
  };

  it('לכל שאלה יש תשובה בכל שלב של הטיול, עם נתונים', () => {
    for (const q of QUESTIONS) {
      for (const now of ALL_TIMES) check(ask(q.id, now), `${q.id} @ ${new Date(now).toISOString()}`);
    }
  });

  it('גם כשהנתונים עוד נטענים, כשהטעינה נכשלה, ובלי חדר', () => {
    const loading = Object.fromEntries(Object.keys(sample()).map((k) => [k, { status: 'loading', value: null }]));
    for (const q of QUESTIONS) {
      for (const now of ALL_TIMES) {
        check(ask(q.id, now, { data: loading }), `${q.id} loading`);
        check(ask(q.id, now, { data: {}, who: null }), `${q.id} error`);
      }
    }
  });

  it('שאלה לא מוכרת מחזירה null', () => {
    expect(answerQuestion('nope', { now: BEFORE })).toBeNull();
  });
});

describe('היום והשעון', () => {
  it('לפני הטיול: מתי מתחילים', () => {
    expect(ask('today', BEFORE).title).toBe('עוד לא בטיול');
    expect(ask('today', BEFORE).lines[0]).toMatch(/12\.08 ברומא, בעוד \d+ ימים/);
    expect(ask('tomorrow', BEFORE).title).toBe('מחר עוד לא בטיול');
  });

  it('ערב הטיסה בישראל: מחר נוחתים ברומא', () => {
    expect(ask('tomorrow', Date.parse('2027-08-11T20:00:00+03:00')).title).toMatch(/^מחר: .*12\.08 · רומא/);
  });

  it('יום בסנטוריני: שעות הנמל, שעת החזרה והלו״ז שלי בלי מה שסימנתי שלא מגיע', () => {
    const t = text(ask('today', nowAt(SANTORINI, '08:00')));
    expect(t).toContain('הספינה בנמל 09:00–23:00');
    expect(t).toContain('חוזרים לספינה עד 22:30');
    expect(t).toContain('יש אירוע אחד בלו״ז שלך היום');
  });

  it('בלילה שהשעון זז: מה היום אומר את זה', () => {
    expect(text(ask('today', nowAt('2027-08-15', '20:00')))).toContain('הלילה מזיזים את השעון שעה קדימה');
    expect(text(ask('today', nowAt(MYKONOS, '20:00')))).toContain('הלילה מזיזים את השעון שעה אחורה');
  });

  it('ספירה לאחור: לפני הטיול עם הטיסה של המשפחה שלי בלבד', () => {
    const t = text(ask('countdown', BEFORE));
    expect(t).toMatch(/^עוד \d+ ימים לטיול/);
    expect(t).toContain('ELAL LY381');
    expect(t).not.toContain('משפחה אחרת');
  });

  it('ספירה לאחור: בטיול, איזה יום מתוך כמה', () => {
    expect(ask('countdown', nowAt(SANTORINI, '12:00')).title).toBe(`יום 6 מתוך ${tripDays.length} בטיול`);
    expect(ask('countdown', nowAt(lastDay.date, '08:00')).lines).toContain('היום הוא היום האחרון.');
  });

  it('שעון הספינה: לפני ההפלגה, ובמיקונוס כשהספינה שעה קדימה', () => {
    expect(ask('shipClock', BEFORE).title).toBe('עוד לא על הספינה');
    const answer = ask('shipClock', nowAt(MYKONOS, '10:00'));
    expect(answer.title).toBe('בספינה עכשיו 11:00');
    expect(text(answer)).toContain('הספינה שעה קדימה מהשעה המקומית');
  });

  it('מתי מזיזים את השעון: שני לילות, ומה כבר עבר', () => {
    const answer = ask('clockChanges', nowAt('2027-08-18', '12:00'));
    expect(answer.title).toBe('השעון זז 2 פעמים בטיול');
    expect(answer.lines[0]).toBe('בלילה שבין 15.08 ל-16.08: שעה קדימה (כבר עבר).');
    expect(answer.lines[1]).toBe('בלילה שבין 19.08 ל-20.08: שעה אחורה.');
    expect(text(answer)).toContain('היום השעה כאן כמו בישראל');
  });

  it('מזג אוויר: ממוצע ליעד של היום, ויום בים מדלג ליעד הבא', () => {
    expect(text(ask('weather', nowAt(SANTORINI, '08:00')))).toContain('23°–28°');
    expect(ask('weather', nowAt('2027-08-16', '08:00')).title).toMatch(/סנטוריני/);
  });
});

describe('הספינה והנמל', () => {
  it('מתי חוזרים: סנטוריני עם מרווח בגלל הרכבל', () => {
    const answer = ask('boardBy', nowAt(SANTORINI, '20:00'));
    expect(answer.title).toBe('היום חוזרים לספינה עד 22:30');
    expect(answer.lines[0]).toBe('נותרו שעתיים ו-30 דקות. ההפלגה יוצאת ב-23:00.');
    expect(text(answer)).toContain('לפחות 90 דקות');
  });

  it('מתי חוזרים: שעון הספינה שונה במיקונוס', () => {
    expect(text(ask('boardBy', nowAt(MYKONOS, '09:00')))).toContain('בשעון הספינה זה 17:30');
  });

  it('מתי חוזרים: אחרי ההפלגה, וביום בים', () => {
    expect(ask('boardBy', nowAt(SANTORINI, '22:45')).title).toBe('כולם צריכים להיות כבר על הספינה');
    expect(ask('boardBy', nowAt(SANTORINI, '23:30')).title).toBe('הפלגנו מסנטוריני');
    expect(text(ask('boardBy', nowAt('2027-08-16', '12:00')))).toContain('היום יום בים');
  });

  it('נקודת מפגש: ביום נמל, כשלא נקבעה, וביום בים', () => {
    const now = nowAt(SANTORINI, '12:00');
    expect(ask('meeting', now).title).toBe('תחנת הרכבל העליונה · 21:00');
    const none = { ...sample(), portDay: ready({ ...sample().portDay.value, meeting: null }) };
    expect(ask('meeting', now, { data: none }).title).toBe('עוד לא נקבעה נקודת מפגש');
    expect(ask('meeting', nowAt('2027-08-16', '12:00')).title).toBe('היום אין יום נמל');
    expect(ask('meeting', now, { data: { portDay: { status: 'loading' } } }).title).toBe('רגע, טוען…');
  });

  it('מי בספינה: רק שמות מהמשפחה שלי, ושאר הקבוצה במספר', () => {
    const answer = ask('aboard', nowAt(SANTORINI, '21:00'));
    expect(answer.title).toBe('עוד לא סומנו: שוקי לוי');
    expect(text(answer)).toContain('כבר על הספינה: דנה לוי.');
    expect(text(answer)).toContain('בכל הקבוצה סומנו 2 מתוך 4.');
    expect(text(answer)).not.toMatch(/כהן/);
  });

  it('איך יוצאים מהנמל: לפני הטיול זה סנטוריני, ובקושאדסי מהמדריך', () => {
    expect(text(ask('getOff', BEFORE))).toContain('הנמל הבא:');
    expect(ask('getOff', BEFORE).title).toMatch(/סנטוריני/);
    expect(ask('getOff', nowAt('2027-08-18', '09:00')).link.to).toBe('/guide/kusadasi');
  });

  it('מה לעשות: מסלולים מהמדריך, וברומא הפניה למדריך לרומא', () => {
    expect(text(ask('sights', nowAt(SANTORINI, '09:00')))).toContain('שביל הצוק');
    expect(ask('sights', nowAt('2027-08-13', '09:00')).link.to).toBe('/rome-guide');
  });

  it('מטבע: אירו ביוון, לירה בטורקיה', () => {
    expect(ask('money', nowAt(SANTORINI, '09:00')).title).toContain('אירו');
    const tr = ask('money', nowAt('2027-08-18', '09:00'));
    expect(tr.title).toContain('לירה טורקית');
    expect(text(tr)).toContain('העודף יינתן בלירות');
  });

  it('משפטים: ביוון באותיות לטיניות', () => {
    const answer = ask('phrases', nowAt(SANTORINI, '09:00'));
    expect(answer.title).toMatch(/^יוונית/);
    expect(text(answer)).toContain('תודה: Efcharistó');
    expect(text(ask('phrases', nowAt('2027-08-18', '09:00')))).toContain('Teşekkür ederim');
  });
});

describe('שלי', () => {
  it('הבא בלו״ז שלי', () => {
    const answer = ask('nextEvent', nowAt(SANTORINI, '18:00'));
    expect(answer.title).toBe('הבא בלו״ז שלך');
    expect(answer.lines[0]).toContain('ארוחת ערב בבית האוכל');
    expect(answer.lines[1]).toBe('מתחיל בעוד שעה.');
  });

  it('הלו״ז שלי היום, בלי אירוע שסימנתי שלא מגיע', () => {
    const answer = ask('myDay', nowAt(SANTORINI, '08:00'));
    expect(answer.title).toBe('אירוע אחד בלו״ז שלך היום');
    expect(answer.lines).toEqual(['19:00–20:30 · ארוחת ערב בבית האוכל · סיפון 5']);
  });

  it('התוכנית: פריטי היום עם אזהרה כשנגמרים אחרי שעת החזרה', () => {
    const answer = ask('plan', nowAt(SANTORINI, '08:00'));
    expect(answer.title).toBe('התוכנית היום בסנטוריני');
    expect(answer.lines[0]).toBe('10:00–13:00 · שביל הצוק (כולם)');
    expect(text(answer)).toMatch(/⚠️ נגמר אחרי שעת החזרה לספינה \(22:30\)/);
    expect(answer.link.to).toBe(`/plan?day=${SANTORINI}`);
  });

  it('משימות: שלי ושל כולם, בלי של אחרים ובלי סגורות', () => {
    const answer = ask('tasks', BEFORE);
    expect(answer.title).toBe('2 משימות פתוחות, 1 באיחור');
    expect(answer.lines[0]).toBe('לחדש דרכון · לפני 10 ימים (שלך)');
    expect(text(answer)).not.toContain('מישהו אחר');
    expect(text(answer)).not.toContain('נסגרה');
  });

  it('צ׳ק ליסט אישי וצ׳ק ליסט החדר', () => {
    expect(ask('packing', BEFORE)).toMatchObject({ title: 'נשארו 1 מתוך 2', lines: ['מטען נייד'] });
    expect(ask('cabinTasks', BEFORE).lines).toEqual(['לקנות מגנטים לדלת (באחריות שוקי)']);
    expect(ask('cabinTasks', BEFORE, { who: { firstName: 'בלי חדר' } }).title).toBe('עדיין לא שויכת לחדר');
  });

  it('הטיסה: רק של המשפחה שלי', () => {
    const answer = ask('flight', BEFORE);
    expect(answer.title).toBe('טיסה · ELAL LY381');
    expect(text(answer)).toContain('המראה ב-06:00 ונחיתה ב-09:00');
    expect(ask('flight', BEFORE, { who: { ...user, family: 'nobody' } }).title).toBe('הטיסה עוד לא בלו״ז');
  });

  it('החדר שלי', () => {
    expect(ask('cabin', BEFORE)).toMatchObject({ title: 'חדר 9254', lines: ['בסיפון 9.', 'חדר עם מרפסת (Ocean View Balcony).'] });
    expect(ask('cabin', BEFORE, { who: null }).title).toBe('עדיין לא שויכת לחדר');
  });
});

describe('חירום', () => {
  it('ביוון: 112, משטרת יוון, השגרירות באתונה והטלפון בחדר', () => {
    const answer = ask('sos', nowAt(SANTORINI, '12:00'));
    expect(answer.title).toBe(`חירום ביוון: ${SOS_NUMBER}`);
    const t = text(answer);
    expect(t).toContain(`משטרת יוון: ${GREECE_POLICE}`);
    expect(t).toContain('שגרירות ישראל באתונה');
    expect(t).not.toContain('שגרירות ישראל ברומא');
    expect(t).toContain('הטלפון שבחדר');
    expect(t).toContain(MFA_SITUATION_ROOM);
  });

  it('לפני הטיול וביום בים: כל הנציגויות', () => {
    for (const now of [BEFORE, nowAt('2027-08-16', '12:00')]) {
      const t = text(ask('sos', now));
      for (const m of missions) expect(t).toContain(m.name);
    }
    expect(text(ask('sos', BEFORE))).not.toContain('הטלפון שבחדר');
  });

  it('מפספסים את הספינה במיקונוס: הנמל הבא הוא נאפולי', () => {
    const t = text(ask('missedShip', nowAt(MYKONOS, '15:00')));
    expect(t).toContain('חוזרים לספינה עד 16:30');
    expect(t).toContain('נאפולי / קאפרי, ');
    expect(t).toContain('הספינה מגיעה ב-07:00');
    expect(t).toContain('סוכן הנמל');
  });

  it('מישהו הלך לאיבוד: נקודת המפגש, שם הספינה ומספר החדר שלי', () => {
    const t = text(ask('lost', nowAt(SANTORINI, '18:00')));
    expect(t).toContain('נקודת המפגש של היום: תחנת הרכבל העליונה ב-21:00');
    expect(t).toContain('Odyssey of the Seas');
    expect(t).toContain('(9254)');
  });

  it('דרכון בטורקיה: הקונסוליה ואזהרת משרד החוץ', () => {
    const t = text(ask('passport', nowAt('2027-08-18', '12:00')));
    expect(t).toContain('הקונסוליה הכללית באיסטנבול');
    expect(t).toContain('+90 531 305 97 88');
    expect(t).toContain('עלול להיות קושי במתן סיוע');
  });

  it('רפואי ומהבית לספינה', () => {
    expect(ask('medical', BEFORE).title).toBe(`בחירום: ${SOS_NUMBER}`);
    expect(text(ask('medical', BEFORE))).toContain('מרכז רפואי');
    const ship = ask('callShip', BEFORE);
    expect(ship.title).toBe(SHIP_FROM_HOME.number);
    expect(text(ship)).toContain('(9254)');
  });

  it('לפני שיורדים לחוף: שעת החזרה של הנמל הבא', () => {
    expect(text(ask('beforeAshore', nowAt('2027-08-16', '12:00')))).toContain('סנטוריני: עד 22:30');
  });

  it('כל מספר טלפון בתשובות מגיע מ-emergencyData.js', () => {
    const known = new Set([
      SOS_NUMBER, GREECE_POLICE, MFA_SITUATION_ROOM, SHIP_FROM_HOME.number,
      ...missions.flatMap((m) => m.lines.map((l) => l.number)),
    ]);
    for (const q of QUESTIONS) {
      for (const now of ALL_TIMES) {
        const found = text(ask(q.id, now)).match(/\+\d[\d ]{6,}\d/g) || [];
        for (const n of found) expect(known.has(n), `${q.id}: ${n}`).toBe(true);
      }
    }
  });
});

// הפרטים שמנהלים ממלאים בדף "פרטים לצ׳אט" (השרת מחזיר רק את החדר והמשפחה של המשתמש המחובר)
describe('פרטים מדף "פרטים לצ׳אט"', () => {
  const INFO = {
    shipEmergency: '911',
    portAgents: { santorini: '+30 22860 12345' },
    musterStation: 'C, סיפון 4',
    family: { insuranceLine: '+972 3 000 0000', phones: [{ name: 'דנה', number: '+972 50 111 1111' }] },
  };
  const withInfo = (info = INFO) => ({ ...sample(), helperInfo: ready(info) });
  const askWith = (id, now, info) => answerQuestion(id, { now, user, data: withInfo(info) });

  it('מספר החירום של הספינה בתשובות החירום, רק על הספינה', () => {
    expect(text(askWith('sos', nowAt(SANTORINI, '12:00')))).toContain('מספר החירום של הספינה הוא 911');
    expect(text(askWith('medical', nowAt(SANTORINI, '12:00')))).toContain('911');
    expect(text(askWith('sos', BEFORE))).not.toContain('911');
  });

  it('סוכן הנמל של אותו נמל, ובנמל בלי מספר: התוכנייה היומית', () => {
    expect(text(askWith('missedShip', nowAt(SANTORINI, '15:00')))).toContain('סוכן הנמל של הספינה בסנטוריני: +30 22860 12345');
    expect(text(askWith('missedShip', nowAt(MYKONOS, '15:00')))).toContain('בתוכנייה היומית');
    expect(text(askWith('beforeAshore', nowAt('2027-08-16', '12:00')))).toContain('(+30 22860 12345)');
  });

  it('ביטוח הנסיעות של המשפחה', () => {
    expect(text(askWith('medical', BEFORE))).toContain('+972 3 000 0000');
    expect(text(ask('medical', BEFORE))).toContain('מוקד 24 השעות של ביטוח הנסיעות');
  });

  it('תחנת ההתכנסות: של החדר, ובלי פרטים איפה למצוא אותה', () => {
    expect(askWith('muster', BEFORE).title).toBe('תחנת ההתכנסות שלך: C, סיפון 4');
    expect(text(ask('muster', BEFORE))).toContain('SeaPass');
    expect(text(askWith('muster', BEFORE, { ...INFO, musterStation: '' }))).toContain('SeaPass');
  });

  it('טלפונים של המשפחה', () => {
    expect(text(askWith('familyPhones', BEFORE))).toContain('דנה: +972 50 111 1111');
    expect(text(askWith('familyPhones', BEFORE, { ...INFO, family: { insuranceLine: '', phones: [] } }))).toContain('עוד לא נשמרו');
    expect(text(askWith('familyPhones', BEFORE, { ...INFO, family: null }))).toContain('לא משויך למשפחה');
    expect(ask('familyPhones', BEFORE).title).toBe('לא הצלחנו לטעון');
  });

  it('כל מספר טלפון מגיע מ-emergencyData.js או מהפרטים שמולאו', () => {
    const known = new Set([
      SOS_NUMBER, GREECE_POLICE, MFA_SITUATION_ROOM, SHIP_FROM_HOME.number,
      ...missions.flatMap((m) => m.lines.map((l) => l.number)),
      INFO.portAgents.santorini, INFO.family.insuranceLine, ...INFO.family.phones.map((p) => p.number),
    ]);
    for (const q of QUESTIONS) {
      for (const now of ALL_TIMES) {
        const found = text(askWith(q.id, now)).match(/\+\d[\d ]{6,}\d/g) || [];
        for (const n of found) expect(known.has(n), `${q.id}: ${n}`).toBe(true);
      }
    }
  });
});

describe('השאלות לפי סוג הטיול', () => {
  const idsFor = (f) => groupsFor(f).flatMap((g) => g.questions.map((q) => q.id));

  it('בהפלגה שלנו מופיעות כל השאלות', () => {
    expect(idsFor({ cruise: true, main: true })).toEqual(QUESTIONS.map((q) => q.id));
  });

  it('בטיסה או בטיול בארץ: בלי ספינה, נמל ומדריכי ההפלגה', () => {
    const groups = groupsFor({ cruise: false, main: false });
    expect(groups.map((g) => g.id)).not.toContain('port');
    const ids = idsFor({ cruise: false, main: false });
    for (const id of ['shipClock', 'boardBy', 'muster', 'missedShip', 'callShip']) expect(ids).not.toContain(id);
    for (const id of ['today', 'tomorrow', 'nextEvent', 'tasks', 'sos', 'lost', 'passport', 'medical', 'weather']) expect(ids).toContain(id);
  });

  it('בהפלגה אחרת: שעות החזרה לספינה ונקודת המפגש, בלי המדריכים של ההפלגה שלנו', () => {
    const ids = idsFor({ cruise: true, main: false });
    for (const id of ['shipClock', 'boardBy', 'meeting', 'aboard']) expect(ids).toContain(id);
    for (const id of ['sights', 'muster', 'missedShip']) expect(ids).not.toContain(id);
  });
});

describe('מזג אוויר בכל טיול אחר (לפי המקום שנבחר ליום)', () => {
  const point = (d) => (d.date === SANTORINI ? { lat: 36.4166, lon: 25.4315, weatherPlace: 'פירה, יוון' } : null);
  const sunny = { [SANTORINI]: { date: SANTORINI, code: 0, min: 24, max: 29, rain: 0, wind: 18, uv: 9 } };

  it('בלי מקום לאף יום אומר מה לעשות', () => {
    expect(answerForecast({ now: nowAt(SANTORINI, '08:00') }, () => null).title).toBe('עוד לא נבחר מקום לתחזית');
  });

  it('ביום עם מקום, כשהתאריך קרוב: התחזית ושעת השקיעה', () => {
    const answer = answerForecast({ now: nowAt(SANTORINI, '08:00'), data: { forecast: ready(sunny) } }, point);
    expect(answer.title).toBe('היום בפירה');
    expect(text(answer)).toContain('24°–29°');
    expect(text(answer)).toMatch(/שקיעה ב-\d\d:\d\d/);
  });

  it('רחוק מהתאריך: מתי התחזית תופיע', () => {
    const answer = answerForecast({ now: BEFORE, data: {} }, point);
    expect(text(answer)).toContain('16 יום לפני');
  });

  it('בזמן הטעינה', () => {
    const answer = answerForecast({ now: nowAt(SANTORINI, '08:00'), data: { forecast: { status: 'loading', value: null } } }, point);
    expect(answer.title).toBe('רגע, טוען…');
  });
});


describe('חגים לאומיים בימי הטיול', () => {
  const FERRAGOSTO = { '2027-08-15': [{ date: '2027-08-15', name: 'Assumption Day', local: 'Ferragosto', country: 'it' }] };
  const before = Date.parse('2027-07-01T09:00:00Z');

  it('השאלה מופיעה בכל טיול', () => {
    expect(QUESTIONS.find((q) => q.id === 'holidays')?.needs).toEqual(['holidays']);
  });

  it('רשימת ימי החג בטיול', () => {
    const answer = answerHolidays({ now: before, data: { holidays: ready(FERRAGOSTO) } });
    expect(answer.title).toBe('יום חג אחד בטיול');
    expect(answer.lines[0]).toContain('חג עליית מריה (Ferragosto)');
    expect(answer.lines[0]).toContain('15.08');
  });

  it('יום מסוים בלי חג', () => {
    const santorini = day(SANTORINI);
    const answer = answerHolidays({ now: before, dayId: santorini.id, data: { holidays: ready(FERRAGOSTO) } });
    expect(answer.title).toContain('אין חג לאומי');
    expect(answer.lines[0]).toContain('יוון');
  });

  it('אין חגים בכלל', () => {
    expect(answerHolidays({ now: before, data: { holidays: ready({}) } }).title).toBe('אין חגים לאומיים בימי הטיול');
  });

  it('טיול בלי מדינות', () => {
    const answer = answerHolidays({ now: before, data: {} }, [{ id: 'x', date: '2027-01-01', place: 'צפת' }]);
    expect(answer.title).toBe('עוד לא ידוע באילו מדינות נהיה');
  });

  it('בזמן הטעינה', () => {
    expect(answerHolidays({ now: before, data: { holidays: { status: 'loading', value: null } } }).title).toBe('רגע, טוען…');
  });
});
