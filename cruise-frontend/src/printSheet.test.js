import { describe, expect, it } from 'vitest';
import { buildSheet, contactLines, emergencyLines, myCabin, myFlights, portAgentLines, sheetDays } from './printSheet';
import { SHIP_FROM_HOME, SOS_NUMBER } from './emergencyData';
import { tripDays } from './tripDays';

// נתונים מומצאים בלבד
const user = { firstName: 'דנה', lastName: 'בדיקה', family: 'alon', cabinNumber: '12001', cabinGuests: ['דנה', 'יואב'] };
const events = [
  { title: 'טיסה חזרה', date: '2027-08-22', time: '15:30', isFlight: true, family: 'alon' },
  { title: 'טיסה הלוך', date: '2027-08-12', time: '06:10', isFlight: true, family: 'alon', location: 'נתב״ג' },
  { title: 'הטיסה של משפחה אחרת', date: '2027-08-12', time: '09:00', isFlight: true, family: 'other' },
  { title: 'ארוחת ערב', date: '2027-08-16', time: '19:00', family: 'alon' },
];

describe('sheetDays', () => {
  it('כל ימי הטיול, עם השעות והחזרה לספינה', () => {
    const days = sheetDays();
    expect(days).toHaveLength(tripDays.length);
    const santorini = days.find((d) => d.id === 'santorini');
    expect(santorini).toMatchObject({ date: '17.08', place: 'סנטוריני', hours: '09:00–23:00', boardBy: '22:30', meetingLine: true });
    const embark = days.find((d) => d.id === 'embark');
    expect(embark).toMatchObject({ hours: 'הפלגה 15:00', boardBy: '13:30', boardLabel: 'צ׳ק-אין עד', meetingLine: false });
    expect(days.find((d) => d.id === 'sea-1').hours).toBe('יום בים');
    expect(days.find((d) => d.id === 'disembark').hours).toBe('עגינה 05:00');
    expect(days.find((d) => d.id === 'rome-2')).toMatchObject({ hours: '', boardBy: '', meetingLine: false });
  });
});

describe('myFlights', () => {
  it('רק הטיסות של המשפחה שלי, לפי הסדר', () => {
    expect(myFlights(events, user)).toEqual([
      { title: 'טיסה הלוך', date: '12.08.2027', time: '06:10', note: 'נתב״ג' },
      { title: 'טיסה חזרה', date: '22.08.2027', time: '15:30', note: '' },
    ]);
  });
  it('בלי אירועים אין טיסות', () => {
    expect(myFlights(null, user)).toEqual([]);
  });
});

describe('myCabin', () => {
  it('החדר שלי ומי בו', () => {
    expect(myCabin(user)).toEqual({ number: '12001', guests: ['דנה', 'יואב'] });
  });
  it('בלי חדר', () => {
    expect(myCabin({ cabinNumber: 'לא שויך' })).toBeNull();
    expect(myCabin(null)).toBeNull();
  });
});

describe('טלפונים', () => {
  const info = {
    shipEmergency: '911',
    musterStation: 'B4',
    portAgents: { mykonos: '+30 000 000 000' },
    family: { insuranceLine: '+972 3 000 0000', phones: [{ name: 'יואב', number: '+972 50 000 0000' }] },
  };
  it('הפרטים שמנהלים מילאו קודם, ואז הקבועים', () => {
    expect(contactLines(info)).toEqual([
      { label: 'חירום בספינה', number: '911' },
      { label: `לספינה מהבית (${SHIP_FROM_HOME.cost} לדקה)`, number: SHIP_FROM_HOME.number },
      { label: 'מוקד ביטוח הנסיעות', number: '+972 3 000 0000' },
      { label: 'יואב', number: '+972 50 000 0000' },
    ]);
    expect(portAgentLines(info)).toEqual([{ label: 'סוכן הנמל, מיקונוס', number: '+30 000 000 000' }]);
  });
  it('בלי פרטים מהשרת (בלי חיבור) נשארים הקבועים', () => {
    expect(contactLines(null)).toEqual([{ label: `לספינה מהבית (${SHIP_FROM_HOME.cost} לדקה)`, number: SHIP_FROM_HOME.number }]);
    expect(portAgentLines(undefined)).toEqual([]);
  });
  it('מספרי החירום כוללים את 112 ואת הנציגויות', () => {
    const lines = emergencyLines();
    expect(lines[0].number).toBe(SOS_NUMBER);
    expect(lines.some((l) => l.label.includes('שגרירות ישראל ברומא'))).toBe(true);
    expect(lines.every((l) => l.number && l.label)).toBe(true);
  });
});

describe('buildSheet', () => {
  it('מחבר הכול לדף אחד', () => {
    const sheet = buildSheet({ user, info: { musterStation: 'B4' }, events });
    expect(sheet.name).toBe('דנה בדיקה');
    expect(sheet.cabin.number).toBe('12001');
    expect(sheet.muster).toBe('B4');
    expect(sheet.flights).toHaveLength(2);
    expect(sheet.days).toHaveLength(tripDays.length);
  });
});
