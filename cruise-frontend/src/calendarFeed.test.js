import { describe, expect, it } from 'vitest';
import { googleSubscribeUrl, webcalUrl } from './calendarFeed';

const url = 'https://royal-q8gn.onrender.com/api/calendar-feed/abc.ics';

describe('יומן שמתעדכן לבד', () => {
  it('קישור הרשמה ליומן של הטלפון', () => {
    expect(webcalUrl(url)).toBe('webcal://royal-q8gn.onrender.com/api/calendar-feed/abc.ics');
  });

  it('קישור ל-Google Calendar', () => {
    const google = new URL(googleSubscribeUrl(url));
    expect(google.host).toBe('calendar.google.com');
    expect(google.searchParams.get('cid')).toBe(webcalUrl(url));
  });
});
