import { describe, expect, it } from 'vitest';
import { monthText, passportMark, passportMessage } from './passportText';

describe('תוקף דרכון', () => {
  it('מציג חודש ושנה', () => {
    expect(monthText('2028-02')).toBe('02/2028');
    expect(monthText('')).toBe('');
  });

  it('אומר לכל אחד אם הדרכון שלו מספיק לטיול', () => {
    expect(passportMessage({ status: 'ok', neededMonth: '2028-02' }).text).toContain('02/2028');
    expect(passportMessage({ status: 'renew', neededMonth: '2028-02' }).tone).toBe('warn');
    expect(passportMessage({ status: 'missing' }).text).toContain('בלי מספר דרכון');
    expect(passportMessage({ status: 'not-needed' })).toBeNull();
  });

  it('מראה למנהלים מי צריך לחדש', () => {
    expect(passportMark({ passport: 'renew', passportExpiry: '2027-12' })).toEqual({ ok: false, text: 'צריך לחדש דרכון (פג ב-12/2027)' });
    expect(passportMark({ passport: 'ok' }).ok).toBe(true);
    expect(passportMark({ passport: 'not-needed' })).toBeNull();
  });
});
