import { describe, expect, it } from 'vitest';
import { bestFirst, bookSummary, photoOfDay, votesText } from './memoryBook';

describe('bookSummary', () => {
  it('counts days, photos and notes, and lists everyone once', () => {
    const days = [
      { date: '2027-08-16', photos: [], notes: [{ user: '1', name: 'דנה כהן', text: 'ים' }] },
      {
        date: '2027-08-17',
        photos: [
          { id: 'a', by: { name: 'יוסי לוי' }, tags: [{ id: '1', name: 'דנה כהן' }] },
          { id: 'b', by: { name: 'משתמש שנמחק' }, tags: [] },
        ],
        notes: [],
      },
    ];
    expect(bookSummary(days)).toEqual({ days: 2, photos: 2, notes: 1, people: ['דנה כהן', 'יוסי לוי'] });
  });

  it('handles an empty journal', () => {
    expect(bookSummary([])).toEqual({ days: 0, photos: 0, notes: 0, people: [] });
  });
});

describe('תמונת היום', () => {
  const a = { id: 'a', votes: 1 };
  const b = { id: 'b', votes: 3 };
  const c = { id: 'c', votes: 3 };
  const d = { id: 'd', votes: 0 };

  it('הכי הרבה בחירות, ובתיקו זו שעלתה קודם', () => {
    expect(photoOfDay([a, b, c, d])).toBe(b);
    expect(photoOfDay([d, { id: 'e' }])).toBeNull();
    expect(photoOfDay([])).toBeNull();
  });

  it('בספר הזיכרונות תמונת היום ראשונה', () => {
    expect(bestFirst([a, b, c, d]).map((p) => p.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(bestFirst([d]).map((p) => p.id)).toEqual(['d']);
    expect(votesText(1)).toBe('בחירה אחת');
    expect(votesText(4)).toBe('4 בחירות');
  });
});
