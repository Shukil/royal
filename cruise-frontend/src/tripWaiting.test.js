import { describe, expect, it } from 'vitest';
import { israelToday, waitingParts } from './tripWaiting';

const trip = (over = {}) => ({ start: '2028-04-10', end: '2028-04-12', archived: false, waiting: { polls: 0, tasks: 0 }, ...over });

describe('waitingParts', () => {
  it('counts the days until the trip', () => {
    expect(waitingParts(trip(), '2028-03-31')).toEqual(['עוד 10 ימים לטיול']);
    expect(waitingParts(trip(), '2028-04-09')).toEqual(['הטיול מתחיל מחר']);
    expect(waitingParts(trip(), '2028-04-10')).toEqual(['הטיול מתחיל היום']);
    expect(waitingParts(trip(), '2028-04-11')).toEqual(['הטיול עכשיו']);
  });

  it('says what waits, in the right number', () => {
    expect(waitingParts(trip({ waiting: { polls: 1, tasks: 1 } }), '2028-04-11'))
      .toEqual(['הטיול עכשיו', 'סקר אחד מחכה להצבעה שלך', 'משימה אחת פתוחה עליך']);
    expect(waitingParts(trip({ waiting: { polls: 3, tasks: 2 } }), '2028-04-11'))
      .toEqual(['הטיול עכשיו', '3 סקרים מחכים להצבעה שלך', '2 משימות פתוחות עליך']);
  });

  it('shows nothing for a trip that ended', () => {
    expect(waitingParts(trip({ archived: true, waiting: null }), '2028-05-01')).toEqual([]);
  });

  it('reads today in Israel', () => {
    // 23:30 UTC ב-31 במרץ הוא כבר 1 באפריל בישראל
    expect(israelToday(new Date('2028-03-31T23:30:00Z'))).toBe('2028-04-01');
  });
});
