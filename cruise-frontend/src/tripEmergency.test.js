import { describe, expect, it } from 'vitest';
import { lineText, tripEmergency } from './tripEmergency';

describe('מידע החירום לפי הטיול', () => {
  it('טיול בארץ: מספרי החירום בישראל, בלי משרד החוץ', () => {
    const e = tripEmergency({ kind: 'land' });
    expect(e.abroad).toBe(false);
    expect(e.sos).toBe('101');
    expect(e.general.map((l) => l.number)).toEqual(['100', '101', '102']);
    expect(e.mfa).toBe(null);
  });

  it('טיסה לחו״ל: 112 וחדר המצב של משרד החוץ', () => {
    const e = tripEmergency({ kind: 'flight' });
    expect(e.abroad).toBe(true);
    expect(e.sos).toBe('112');
    expect(e.mfa).toMatch(/^\+972/);
  });

  it('המספרים שמנהלים הוסיפו לטיול, בלי שורות פגומות', () => {
    const e = tripEmergency({
      kind: 'flight',
      emergency: { lines: [{ label: 'המדריך', number: '050-1234567', whatsapp: true }, { label: 'ריק', number: ' ' }, null], note: ' נפגשים בלובי ' },
    });
    expect(e.lines).toEqual([{ label: 'המדריך', number: '050-1234567', whatsapp: true }]);
    expect(e.note).toBe('נפגשים בלובי');
    expect(lineText(e.lines[0])).toBe('המדריך: 050-1234567 (ווטסאפ)');
  });

  it('טיול בלי מידע חירום', () => {
    expect(tripEmergency({ kind: 'cruise' }).lines).toEqual([]);
  });
});
