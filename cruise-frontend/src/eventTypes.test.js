import { describe, expect, it } from 'vitest';
import { categoryIcon, formatDate, formatDay, formatWhen, formFromEvent } from './eventTypes';

describe('תצוגת אירועים', () => {
  it('formatWhen', () => {
    expect(formatWhen({ allDay: true, time: '10:00' })).toBe('יום שלם');
    expect(formatWhen({ time: '19:00' })).toBe('19:00');
    expect(formatWhen({ time: '19:00', endTime: '21:30' })).toBe('19:00–21:30');
  });

  it('formatDate ו-formatDay', () => {
    expect(formatDate('2027-07-29')).toBe('29.07.2027');
    expect(formatDay('2027-08-17')).toBe('יום שלישי 17.08');
  });

  it('אייקון לפי סוג ההזמנה, וריק לסוג לא מוכר', () => {
    expect(categoryIcon({ category: 'dining' })).toBe('🍽️');
    expect(categoryIcon({ category: 'general' })).toBe('');
    expect(categoryIcon({})).toBe('');
  });

  it('formFromEvent ממלא ערכי ברירת מחדל לשדות חסרים', () => {
    const form = formFromEvent({ type: 'family', title: 'פיקניק', date: '2027-08-13', allDay: false });
    expect(form).toMatchObject({ time: '10:00', endTime: '', location: '', invitees: [], category: 'general', confirmation: '' });
  });
});
