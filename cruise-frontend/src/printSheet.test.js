import { describe, expect, it } from 'vitest';
import { buildSheet, contactLines, emergencyLines, myCabin, myFlights, portAgentLines, sheetDays, tripEmergencyLines } from './printSheet';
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

describe('דף לכל טיול', () => {
  const info = { shipEmergency: '911', musterStation: 'B4', family: { insuranceLine: '+972 3 000 0000', phones: [{ name: 'יואב', number: '+972 50 000 0000' }] } };
  const homeTrip = {
    _id: 't1', name: 'טיול לצפון', kind: 'land',
    emergency: { lines: [{ label: 'המדריך', number: '050-1234567', whatsapp: true }], note: '' },
  };
  const homeDays = [{ id: 'day-1', date: '2028-04-10', weekday: 'שני', place: 'צפת' }];
  const home = { cruise: false, main: false };

  it('טיול בארץ: שם הטיול, בלי ספינה, תחנת התכנסות או ביטוח נסיעות', () => {
    const sheet = buildSheet({ user, info, events: [], f: home, trip: homeTrip, days: homeDays });
    expect(sheet.title).toBe('טיול לצפון');
    expect(sheet.cruise).toBe(false);
    expect(sheet.muster).toBe('');
    expect(sheet.contacts).toEqual([{ label: 'יואב', number: '+972 50 000 0000' }]);
    expect(sheet.emergency.map((l) => l.number)).toEqual(['100', '101', '102', '050-1234567']);
    expect(sheet.emergency.at(-1).label).toBe('המדריך (ווטסאפ)');
  });

  it('טיסה לחו״ל: 112, משרד החוץ וביטוח הנסיעות', () => {
    const flightTrip = { ...homeTrip, kind: 'flight', emergency: null };
    expect(tripEmergencyLines(flightTrip).map((l) => l.number)[0]).toBe('112');
    const sheet = buildSheet({ user, info, events: [], f: home, trip: flightTrip, days: homeDays });
    expect(sheet.contacts.map((l) => l.label)).toEqual(['מוקד ביטוח הנסיעות', 'יואב']);
    expect(sheet.emergency.some((l) => l.label.includes('משרד החוץ'))).toBe(true);
  });

  it('בהפלגה שלנו נוספים המספרים שמנהלים הוסיפו לטיול', () => {
    const sheet = buildSheet({ user, info, events, trip: { ...homeTrip, kind: 'cruise' } });
    expect(sheet.emergency.slice(0, emergencyLines().length)).toEqual(emergencyLines());
    expect(sheet.emergency.at(-1)).toEqual({ label: 'המדריך (ווטסאפ)', number: '050-1234567' });
  });
});
