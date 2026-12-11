import { describe, expect, it } from 'vitest';
import { at, tripDays } from './tripDays';
import { QUESTIONS, answerQuestion, formatLeft, tripPhase } from './tripHelper';

const MINUTE = 60 * 1000;
const day = (date) => tripDays.find((d) => d.date === date);
const nowAt = (date, time) => at(day(date), time);
const ask = (id, ctx) => answerQuestion(id, { events: [], eventsStatus: 'ready', shipDays: {}, user: null, ...ctx });
const text = (answer) => [answer.title, ...answer.lines].join('\n');

const BEFORE = Date.parse('2026-12-11T12:00:00+02:00');
const AFTER = Date.parse('2027-09-01T12:00:00+03:00');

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

describe('tripPhase', () => {
  it('לפני, במהלך ואחרי הטיול', () => {
    expect(tripPhase(BEFORE).phase).toBe('before');
    expect(tripPhase(nowAt('2027-08-17', '12:00'))).toMatchObject({ phase: 'during', day: { date: '2027-08-17' } });
    expect(tripPhase(AFTER).phase).toBe('after');
  });
});

describe('כל השאלות', () => {
  it('לכל שאלה יש תשובה עם כותרת בכל שלב של הטיול', () => {
    const times = [BEFORE, ...tripDays.flatMap((d) => [at(d, '06:00'), at(d, '23:30')]), AFTER];
    for (const q of QUESTIONS) {
      for (const now of times) {
        const answer = ask(q.id, { now });
        expect(answer.title, `${q.id} @ ${new Date(now).toISOString()}`).toBeTruthy();
        expect(Array.isArray(answer.lines)).toBe(true);
      }
    }
  });

  it('שאלה לא מוכרת מחזירה null', () => {
    expect(answerQuestion('nope', { now: BEFORE })).toBeNull();
  });
});

describe('מה היום / מה מחר', () => {
  it('לפני הטיול: מתי מתחילים', () => {
    const answer = ask('today', { now: BEFORE });
    expect(answer.title).toBe('עוד לא בטיול');
    expect(answer.lines[0]).toMatch(/12\.08 ברומא, בעוד \d+ ימים/);
    expect(ask('tomorrow', { now: BEFORE }).title).toBe('מחר עוד לא בטיול');
  });

  it('ערב הטיסה בישראל: מחר נוחתים ברומא', () => {
    const answer = ask('tomorrow', { now: Date.parse('2027-08-11T20:00:00+03:00') });
    expect(answer.title).toBe('מחר: חמישי 12.08 · רומא');
  });

  it('היום בסנטוריני: שעות הספינה, שעת החזרה ומספר האירועים שלי', () => {
    const events = [
      { id: '1', date: '2027-08-17', time: '10:00', title: 'רכבל', myRsvp: 'yes' },
      { id: '2', date: '2027-08-17', time: '12:00', title: 'ארוחה', myRsvp: 'no' },
      { id: '3', date: '2027-08-18', time: '09:00', title: 'אפסוס' },
    ];
    const answer = ask('today', { now: nowAt('2027-08-17', '08:00'), events });
    expect(answer.title).toBe('שלישי 17.08 · סנטוריני');
    expect(answer.lines).toContain('הספינה בנמל 09:00–23:00.');
    expect(answer.lines).toContain('חוזרים לספינה עד 22:30.');
    expect(answer.lines).toContain('יש אירוע אחד בלו״ז שלך היום.');
    expect(answer.link.to).toBe('/guide/santorini');
  });

  it('ביום העלייה לספינה: עולים עד סגירת הצ׳ק-אין', () => {
    const answer = ask('tomorrow', { now: nowAt('2027-08-14', '20:00') });
    expect(answer.title).toBe('מחר: ראשון 15.08 · רומא (צ׳יוויטווקיה)');
    expect(answer.lines).toContain('עולים לספינה עד 13:30 (לסגירת הצ׳ק-אין).');
  });

  it('מחר אחרי מיקונוס: יום בים, והלילה השעון זז שעה אחורה', () => {
    const answer = ask('tomorrow', { now: nowAt('2027-08-19', '20:00') });
    expect(answer.title).toBe('מחר: שישי 20.08 · יום בים');
    expect(answer.lines).toContain('הלילה מזיזים את השעון שעה אחורה.');
  });

  it('ביום האחרון ואחרי הטיול', () => {
    expect(ask('tomorrow', { now: nowAt('2027-08-22', '08:00') }).title).toBe('מחר כבר בבית');
    expect(ask('today', { now: AFTER }).title).toBe('הטיול נגמר');
    expect(ask('tomorrow', { now: AFTER }).title).toBe('הטיול נגמר');
  });
});

describe('מתי חוזרים לספינה', () => {
  it('לפני הטיול: היום שבו עולים לספינה', () => {
    const answer = ask('boardBy', { now: BEFORE });
    expect(answer.title).toBe('עוד לא עלינו לספינה');
    expect(text(answer)).toContain('ראשון 15.08');
    expect(text(answer)).toContain('עולים לספינה עד 13:30');
  });

  it('בסנטוריני לפני שעת החזרה: כמה זמן נשאר, ומרווח הביטחון של היום', () => {
    const answer = ask('boardBy', { now: nowAt('2027-08-17', '21:00') });
    expect(answer.title).toBe('היום חוזרים לספינה עד 22:30');
    expect(answer.lines[0]).toBe('נותרו שעה ו-30 דקות. ההפלגה יוצאת ב-23:00.');
    expect(text(answer)).toContain('לפחות 90 דקות לפני, בגלל התור לרכבל למטה והסירות');
    expect(text(answer)).not.toContain('שעון הספינה');
  });

  it('כשהספינה בשעה אחרת: שעת החזרה גם בשעון הספינה', () => {
    const shipDays = { '2027-08-17': { shift: 1 } };
    const answer = ask('boardBy', { now: nowAt('2027-08-17', '21:00'), shipDays });
    expect(text(answer)).toContain('שעה קדימה');
    expect(text(answer)).toContain('בשעון הספינה זה 23:30');
  });

  it('אחרי שעת החזרה ואחרי ההפלגה', () => {
    expect(ask('boardBy', { now: nowAt('2027-08-17', '22:45') }).title).toBe('כולם צריכים להיות כבר על הספינה');
    const sailed = ask('boardBy', { now: nowAt('2027-08-17', '23:30') });
    expect(sailed.title).toBe('הפלגנו מסנטוריני');
    expect(text(sailed)).toContain('רביעי 18.08');
    expect(text(sailed)).toContain('חוזרים לספינה עד 18:30');
  });

  it('ביום בים: אין שעת חזרה, והנמל הבא', () => {
    const answer = ask('boardBy', { now: nowAt('2027-08-16', '12:00') });
    expect(answer.title).toBe('היום אין שעת חזרה לספינה');
    expect(answer.lines[0]).toBe('היום יום בים, לא יורדים מהספינה.');
    expect(answer.lines[1]).toContain('סנטוריני');
  });

  it('ברומא לפני ההפלגה וביום הירידה', () => {
    expect(ask('boardBy', { now: nowAt('2027-08-13', '12:00') }).lines[0]).toBe('עוד לא עלינו לספינה.');
    const last = ask('boardBy', { now: nowAt('2027-08-22', '08:00') });
    expect(last.lines).toEqual(['היום יורדים מהספינה בסוף ההפלגה.', 'אין עוד ימים שבהם חוזרים לספינה.']);
  });
});

describe('מה השעה בספינה', () => {
  it('לפני ההפלגה: השעה בישראל, ושעון הספינה רק בימי ההפלגה', () => {
    const answer = ask('shipClock', { now: Date.parse('2026-12-11T12:00:00+02:00') });
    expect(answer.title).toBe('עוד לא על הספינה');
    expect(answer.lines).toContain('בישראל: 12:00.');
  });

  it('בנמל: שעון הספינה, השעה המקומית ושעון ישראל', () => {
    const answer = ask('shipClock', { now: nowAt('2027-08-21', '10:00') });
    expect(answer.title).toBe('בספינה עכשיו 10:00');
    expect(answer.lines).toContain('השעה המקומית בנאפולי / קאפרי: 10:00.');
    expect(answer.lines).toContain('בישראל: 11:00.');
    expect(answer.lines).toContain('שעון הספינה היום כמו השעה המקומית.');
  });

  it('כשהספינה שעה אחורה מהשעה המקומית', () => {
    const answer = ask('shipClock', { now: nowAt('2027-08-18', '10:00'), shipDays: { '2027-08-18': { shift: -1 } } });
    expect(answer.title).toBe('בספינה עכשיו 09:00');
    expect(text(answer)).toContain('הספינה שעה אחורה מהשעה המקומית');
  });

  it('בלילה שבו השעון זז: מזהירים, ובשעה הנוספת עדיין לפי 19.08', () => {
    const answer = ask('shipClock', { now: nowAt('2027-08-19', '23:30') });
    expect(answer.title).toBe('בספינה עכשיו 23:30');
    expect(answer.lines).toContain('הלילה מזיזים את השעון שעה אחורה.');
  });

  it('בלי נתוני שעון הספינה מהשרת: אומרים שזו השעה לפי לוח ההפלגות', () => {
    const answer = ask('shipClock', { now: nowAt('2027-08-16', '10:00'), shipDays: null });
    expect(text(answer)).toContain('לא הצלחנו לבדוק');
    expect(text(answer)).not.toContain('השעה המקומית ב');
  });
});

describe('מה הבא בלו״ז שלי', () => {
  const events = [
    { id: 'past', date: '2027-08-17', time: '08:00', endTime: '09:00', title: 'ארוחת בוקר' },
    { id: 'no', date: '2027-08-17', time: '11:00', title: 'שייט', myRsvp: 'no' },
    { id: 'next', date: '2027-08-17', time: '12:30', title: 'ארוחה באויה', location: 'אויה' },
    { id: 'later', date: '2027-08-18', time: '09:00', title: 'אפסוס' },
    { id: 'pre', date: '2027-07-29', time: '19:00', title: 'מפגש לפני הטיסה' },
  ];

  it('האירוע הבא, בעוד כמה זמן, ומה אחריו (בלי מה שסימנתי שלא מגיע)', () => {
    const answer = ask('nextEvent', { now: nowAt('2027-08-17', '10:00'), events });
    expect(answer.title).toBe('הבא בלו״ז שלך');
    expect(answer.lines[0]).toBe('ארוחה באויה, יום שלישי 17.08 · 12:30 · אויה');
    expect(answer.lines[1]).toBe('מתחיל בעוד שעתיים ו-30 דקות.');
    expect(answer.lines[2]).toContain('אפסוס');
    expect(answer.link.to).toBe('/schedule/next');
  });

  it('אירוע שקורה עכשיו', () => {
    const answer = ask('nextEvent', { now: nowAt('2027-08-17', '08:30'), events });
    expect(answer.title).toBe('עכשיו בלו״ז שלך');
    expect(answer.lines[0]).toBe('ארוחת בוקר (08:00–09:00)');
  });

  it('אירוע לפני הטיול לפי שעון ישראל', () => {
    const answer = ask('nextEvent', { now: Date.parse('2027-07-29T18:00:00+03:00'), events });
    expect(answer.lines[0]).toContain('מפגש לפני הטיסה');
    expect(answer.lines[1]).toBe('מתחיל בעוד שעה.');
  });

  it('אין אירועים, הלו״ז נטען, או שלא נטען', () => {
    expect(ask('nextEvent', { now: AFTER, events }).title).toBe('אין אירועים קרובים');
    expect(ask('nextEvent', { now: BEFORE, events: null, eventsStatus: 'loading' }).title).toBe('הלו״ז נטען');
    expect(ask('nextEvent', { now: BEFORE, events: null, eventsStatus: 'error' }).title).toBe('הלו״ז לא נטען');
  });
});

describe('איפה החדר שלי', () => {
  it('בלי חדר', () => {
    expect(ask('cabin', { now: BEFORE, user: { cabinNumber: '' } }).title).toBe('עדיין לא שויכת לחדר');
    expect(ask('cabin', { now: BEFORE, user: null }).title).toBe('עדיין לא שויכת לחדר');
  });

  it('רק החדר של המשתמש המחובר, עם הסיפון והסוג', () => {
    const user = { cabinNumber: '12345', cabinTypes: { 12345: 'balcony', 99999: 'interior' } };
    const answer = ask('cabin', { now: BEFORE, user });
    expect(answer.title).toBe('חדר 12345');
    expect(answer.lines).toEqual(['בסיפון 12.', 'חדר עם מרפסת (Ocean View Balcony).']);
    expect(text(answer)).not.toContain('99999');
  });
});
