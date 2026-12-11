import { describe, expect, it } from 'vitest';
import { googleCalendarUrl, icsCalendar, icsContent } from './calendar';

const dinner = {
  id: 'ev1',
  title: 'ארוחת ערב',
  date: '2027-08-17',
  time: '19:00',
  endTime: '21:30',
  location: 'מסעדה, סיפון 5',
  description: 'שורה ראשונה\nשורה שנייה; עם פסיק, ונקודה-פסיק',
};

const params = (url) => new URL(url).searchParams;
const unfold = (ics) => ics.replace(/\r\n /g, '');

describe('googleCalendarUrl', () => {
  it('שעות "צפות" בלי אזור זמן, עם מקום ופרטים', () => {
    const p = params(googleCalendarUrl(dinner, 'https://example.com/event/ev1'));
    expect(p.get('dates')).toBe('20270817T190000/20270817T213000');
    expect(p.get('text')).toBe('ארוחת ערב');
    expect(p.get('location')).toBe('מסעדה, סיפון 5');
    expect(p.get('details')).toContain('https://example.com/event/ev1');
  });

  it('בלי שעת סיום האירוע נמשך שעה, גם כשזה עובר חצות', () => {
    const p = params(googleCalendarUrl({ ...dinner, time: '23:30', endTime: '' }));
    expect(p.get('dates')).toBe('20270817T233000/20270818T003000');
  });

  it('אירוע של יום שלם נגמר ביום שאחרי, גם בסוף חודש', () => {
    const p = params(googleCalendarUrl({ ...dinner, allDay: true, date: '2027-07-31' }));
    expect(p.get('dates')).toBe('20270731/20270801');
  });

  it('בלי מקום אין פרמטר location', () => {
    expect(params(googleCalendarUrl({ ...dinner, location: '' })).has('location')).toBe(false);
  });
});

describe('קובץ ics', () => {
  it('מבנה תקין עם שורות CRLF', () => {
    const ics = icsContent(dinner);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    const lines = unfold(ics).split('\r\n');
    expect(lines).toContain('DTSTART:20270817T190000');
    expect(lines).toContain('DTEND:20270817T213000');
    expect(lines).toContain('UID:ev1@odyssey-cruise-2027');
  });

  it('בורח מתווים מיוחדים לפי RFC 5545', () => {
    const lines = unfold(icsContent(dinner)).split('\r\n');
    expect(lines).toContain('LOCATION:מסעדה\\, סיפון 5');
    expect(lines.find((l) => l.startsWith('DESCRIPTION:'))).toBe(
      'DESCRIPTION:שורה ראשונה\\nשורה שנייה\\; עם פסיק\\, ונקודה-פסיק',
    );
  });

  it('אף שורה לא עוברת 75 בתים, ותווים בעברית לא נחתכים באמצע', () => {
    const long = { ...dinner, description: 'טקסט ארוך בעברית '.repeat(30) };
    const ics = icsContent(long);
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
      expect(line).not.toContain('�');
    }
    expect(unfold(ics)).toContain(`DESCRIPTION:${long.description}`);
  });

  it('אירוע של יום שלם ותזכורות', () => {
    const lines = unfold(icsContent({ ...dinner, allDay: true, alarms: [120, 60] })).split('\r\n');
    expect(lines).toContain('DTSTART;VALUE=DATE:20270817');
    expect(lines).toContain('DTEND;VALUE=DATE:20270818');
    expect(lines.filter((l) => l === 'BEGIN:VALARM')).toHaveLength(2);
    expect(lines).toContain('TRIGGER:-PT120M');
    expect(lines).toContain('TRIGGER:-PT60M');
  });

  it('כמה אירועים בקובץ אחד', () => {
    const ics = icsCalendar([dinner, { ...dinner, id: 'ev2' }]);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('UID:ev2@odyssey-cruise-2027');
  });
});
