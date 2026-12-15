import { describe, expect, it } from 'vitest';
import { filledOptions, leaders, myChoices, percentOf, votesText } from './pollsView';

describe('pollsView', () => {
  it('rounds percents and handles no votes', () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(2, 3)).toBe(67);
    expect(percentOf(0, 0)).toBe(0);
  });

  it('finds the leading answers, including a tie', () => {
    expect(leaders([{ count: 1 }, { count: 3 }, { count: 0 }])).toEqual([1]);
    expect(leaders([{ count: 2 }, { count: 2 }])).toEqual([0, 1]);
    expect(leaders([{ count: 0 }, { count: 0 }])).toEqual([]);
  });

  it('keeps only filled answers', () => {
    expect(filledOptions([' פיצה ', '', '  ', 'סושי'])).toEqual(['פיצה', 'סושי']);
  });

  it('says how many voted', () => {
    expect(votesText(0)).toBe('עוד לא הצביעו');
    expect(votesText(1)).toBe('הצבעה אחת');
    expect(votesText(4)).toBe('4 הצבעות');
  });

  it('myChoices: הבחירות שלי, גם מתשובה ישנה של השרת', () => {
    expect(myChoices({ myVotes: [0, 2], myVote: 0 })).toEqual([0, 2]);
    expect(myChoices({ myVote: 1 })).toEqual([1]);
    expect(myChoices({ myVote: 0 })).toEqual([0]);
    expect(myChoices({ myVote: null })).toEqual([]);
  });
});
