import { describe, expect, it } from 'vitest';
import { bookSummary } from './memoryBook';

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
