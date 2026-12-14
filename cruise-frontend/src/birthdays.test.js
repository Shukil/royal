import { describe, expect, it } from 'vitest';
import { birthdayLine, byDay, daysInMonth, joinBirthday, namesText, splitBirthday } from './birthdays';

describe('ימי הולדת בטיול', () => {
  it('מקבץ לפי יום, עם השם הפרטי', () => {
    const map = byDay([
      { date: '2027-08-17', name: 'נועה ברק', firstName: 'נועה' },
      { date: '2027-08-17', name: 'דן שחר', firstName: 'דן' },
      { date: '2027-08-19', name: 'יעל כהן', firstName: 'יעל' },
    ]);
    expect(map).toEqual({ '2027-08-17': ['נועה', 'דן'], '2027-08-19': ['יעל'] });
  });

  it('שמות בעברית עם ו׳ החיבור', () => {
    expect(namesText(['נועה'])).toBe('נועה');
    expect(namesText(['נועה', 'דן'])).toBe('נועה ודן');
    expect(namesText(['נועה', 'דן', 'יעל'])).toBe('נועה, דן ויעל');
    expect(birthdayLine(['נועה'])).toBe('🎂 היום יום ההולדת של נועה. מזל טוב!');
    expect(birthdayLine(['דן'], 'מחר')).toBe('🎂 מחר יום ההולדת של דן. מזל טוב!');
    expect(birthdayLine([])).toBe('');
  });

  it('יום וחודש בלבד, הלוך וחזור', () => {
    expect(splitBirthday('08-17')).toEqual({ month: '08', day: '17' });
    expect(splitBirthday(null)).toEqual({ month: '', day: '' });
    expect(joinBirthday('17', '08')).toBe('08-17');
    expect(joinBirthday('17', '')).toBe('');
    expect(daysInMonth('02')).toBe(29);
    expect(daysInMonth('04')).toBe(30);
  });
});
