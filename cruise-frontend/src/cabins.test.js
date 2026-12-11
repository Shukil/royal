import { describe, expect, it } from 'vitest';
import { CABIN_TYPES, deckOf, findCabin, groupCabinNumbers } from './cabins';

// משתמש לדוגמה, בצורה שהשרת שולח (מספרים ושמות מומצאים)
const user = {
  cabinNumber: '9123',
  cabinGuests: ['דנה', 'יואב'],
  cabinTypes: { 9123: 'balcony', 7001: 'interior', 12050: 'balcony' },
};

describe('חדרים', () => {
  it('deckOf: הסיפון הוא כל הספרות חוץ משלוש האחרונות', () => {
    expect(deckOf('9123')).toBe('9');
    expect(deckOf('12050')).toBe('12');
    expect(deckOf('123')).toBe('');
  });

  it('findCabin מחזיר את החדר עם השותפים ופרטי הסוג', () => {
    const cabin = findCabin(user);
    expect(cabin).toMatchObject({ number: '9123', guests: ['דנה', 'יואב'], known: true, type: CABIN_TYPES.balcony.type });
  });

  it('חדר בלי סוג ידוע מוצג עם המספר והשותפים בלבד', () => {
    const cabin = findCabin({ ...user, cabinNumber: '5555' });
    expect(cabin).toEqual({ number: '5555', guests: ['דנה', 'יואב'], known: false });
  });

  it('בלי חדר, או מספר לא תקין, מחזיר null', () => {
    expect(findCabin(null)).toBeNull();
    expect(findCabin({ cabinNumber: '' })).toBeNull();
    expect(findCabin({ cabinNumber: '9A12' })).toBeNull();
  });

  it('groupCabinNumbers ממוינים', () => {
    expect(groupCabinNumbers(user)).toEqual(['12050', '7001', '9123']);
    expect(groupCabinNumbers(null)).toEqual([]);
  });
});
