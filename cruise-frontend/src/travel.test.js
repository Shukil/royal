import { describe, expect, it } from 'vitest';
import { countdownFlight, inDays, travelLine, travelNow } from './travel';

const out = { id: '1', kind: 'flight', mine: true, title: 'אל על LY381', from: 'תל אביב', to: 'רומא', date: '2027-08-11', time: '06:30', endTime: '09:45' };
const hotel = { id: '2', kind: 'stay', mine: true, title: 'Hotel Artemide', address: 'Via Nazionale 22', date: '2027-08-11', endDate: '2027-08-13' };
const back = { id: '3', kind: 'flight', mine: true, title: 'אל על LY382', from: 'רומא', to: 'תל אביב', date: '2027-08-22', time: '18:00' };
const theirs = { ...out, id: '4', mine: false, title: 'ויזאייר', date: '2027-08-11' };
const items = [out, hotel, theirs, back];

describe('travelLine', () => {
  it('writes a flight and a stay in one line', () => {
    expect(travelLine(out)).toBe('אל על LY381 · תל אביב ← רומא · 11.08 06:30–09:45');
    expect(travelLine(hotel)).toBe('Hotel Artemide · Via Nazionale 22 · 11.08–13.08');
    expect(travelLine({ kind: 'flight', title: 'טיסה', date: '2027-08-11' })).toBe('טיסה · 11.08');
  });
});

describe('travelNow', () => {
  it('shows my flights today, where I sleep tonight and what comes next', () => {
    const now = travelNow(items, '2027-08-11');
    expect(now.flights.map((f) => f.id)).toEqual(['1']);
    expect(now.tonight?.id).toBe('2');
    expect(now.next?.id).toBe('3');
  });

  it('stops the stay on the check-out day', () => {
    expect(travelNow(items, '2027-08-12').tonight?.id).toBe('2');
    expect(travelNow(items, '2027-08-13').tonight).toBeNull();
  });

  it('shows the next one before the trip', () => {
    const now = travelNow(items, '2027-08-01');
    expect(now.flights).toEqual([]);
    expect(now.tonight).toBeNull();
    expect(now.next?.id).toBe('1');
  });

  it('counts days in words', () => {
    expect(inDays('2027-08-11', '2027-08-10')).toBe('מחר');
    expect(inDays('2027-08-12', '2027-08-10')).toBe('מחרתיים');
    expect(inDays('2027-08-20', '2027-08-10')).toBe('בעוד 10 ימים');
  });
});

describe('countdownFlight', () => {
  it('takes my last flight before boarding, not the flight home or another family\'s', () => {
    expect(countdownFlight(items, '2027-08-15')?.id).toBe('1');
    const leg2 = { ...out, id: '5', title: 'אל על LY383', date: '2027-08-11', time: '12:00' };
    expect(countdownFlight([out, leg2, theirs, back], '2027-08-15')?.id).toBe('5');
  });

  it('gives nothing when my family has no flight to the cruise yet', () => {
    expect(countdownFlight([theirs, back, hotel], '2027-08-15')).toBeNull();
    expect(countdownFlight(null, '2027-08-15')).toBeNull();
  });
});
