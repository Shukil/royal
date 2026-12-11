import { describe, expect, it } from 'vitest';
import { checkItem, dayLabel, planDays } from './planChecks';
import { tripDays } from './tripDays';

// ימים לדוגמה בצורה של tripDays
const port = { date: '2027-08-18', weekday: 'רביעי', arrive: '09:00', depart: '19:00', boardBy: '18:30' };
const tenderPort = { ...port, planMargin: 90, planMarginWhy: 'הסירות' };
const boarding = { date: '2027-08-15', weekday: 'ראשון', depart: '15:00', boardBy: '13:30', boardVerb: 'עולים' };
const city = { date: '2027-08-13', weekday: 'שישי' };

describe('checkItem', () => {
  it('פריט שמסתדר עם שעות הספינה בלי בעיות', () => {
    expect(checkItem({ start: '10:00', end: '16:00' }, port)).toEqual([]);
  });

  it('יום בלי שעות ספינה (רומא) לא מחזיר בעיות גם בשעות מאוחרות', () => {
    expect(checkItem({ start: '06:00', end: '23:30' }, city)).toEqual([]);
  });

  it('מתריע על פריט שמתחיל לפני שהספינה מגיעה', () => {
    const issues = checkItem({ start: '08:30', end: '10:00' }, port);
    expect(issues).toEqual([{ level: 'warn', text: expect.stringContaining('09:00') }]);
    expect(issues[0].text).toContain('לפני שהספינה מגיעה');
  });

  it('שגיאה כשהפריט נגמר אחרי שעת החזרה לספינה', () => {
    const issues = checkItem({ start: '15:00', end: '18:45' }, port);
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe('error');
    expect(issues[0].text).toContain('שעת החזרה לספינה (18:30)');
  });

  it('אזהרה עם מספר הדקות שנשארו כשהפריט נגמר בתוך מרווח הביטחון (45 דקות)', () => {
    const issues = checkItem({ start: '15:00', end: '18:00' }, port);
    expect(issues).toEqual([{ level: 'warn', text: expect.stringContaining('נשארות רק 30 דקות') }]);
  });

  it('בדיוק 45 דקות לפני שעת החזרה זה עדיין בסדר', () => {
    expect(checkItem({ start: '15:00', end: '17:45' }, port)).toEqual([]);
  });

  it('נגמר בדיוק בשעת החזרה: אזהרה, לא שגיאה', () => {
    const issues = checkItem({ start: '15:00', end: '18:30' }, port);
    expect(issues.map((i) => i.level)).toEqual(['warn']);
    expect(issues[0].text).toContain('נשארות רק 0 דקות');
  });

  it('משתמש במרווח של היום (planMargin) ומסביר למה', () => {
    // 17:15 מסתדר עם מרווח של 45 דקות, אבל לא עם 90
    expect(checkItem({ start: '15:00', end: '17:15' }, port)).toEqual([]);
    const issues = checkItem({ start: '15:00', end: '17:15' }, tenderPort);
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe('warn');
    expect(issues[0].text).toContain('נשארות רק 75 דקות');
    expect(issues[0].text).toContain('לפחות 90 דקות בגלל הסירות');
  });

  it('ביום העלייה לספינה מדבר על סגירת הצ׳ק-אין', () => {
    const [issue] = checkItem({ start: '11:00', end: '14:00' }, boarding);
    expect(issue.level).toBe('error');
    expect(issue.text).toContain('סגירת הצ׳ק-אין (13:30)');
  });

  it('פריט בלי שעת סיום נבדק לפי שעת ההתחלה', () => {
    expect(checkItem({ start: '18:40' }, port).map((i) => i.level)).toEqual(['error']);
    expect(checkItem({ start: '12:00', end: '' }, port)).toEqual([]);
  });

  it('יכול להחזיר שתי בעיות יחד', () => {
    const issues = checkItem({ start: '08:00', end: '19:00' }, port);
    expect(issues.map((i) => i.level)).toEqual(['warn', 'error']);
  });
});

describe('planDays', () => {
  it('כולל את כל ימי הטיול חוץ מהימים בים', () => {
    expect(planDays.length).toBe(tripDays.length - tripDays.filter((d) => d.sea).length);
    expect(planDays.some((d) => d.sea)).toBe(false);
  });
});

describe('dayLabel', () => {
  it('יום בשבוע ותאריך קצר', () => {
    expect(dayLabel({ weekday: 'שלישי', date: '2027-08-17' })).toBe('שלישי 17.08');
  });
});
