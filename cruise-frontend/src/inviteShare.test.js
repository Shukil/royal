import { describe, expect, it } from 'vitest';
import { canShare, inviteDates, inviteMessage, whatsappUrl } from './inviteShare';

describe('inviteDates', () => {
  it('writes the days of one month once', () => {
    expect(inviteDates('2027-08-12', '2027-08-22')).toBe('12–22.08.2027');
  });

  it('writes both months when they differ', () => {
    expect(inviteDates('2027-08-28', '2027-09-03')).toBe('28.08–03.09.2027');
  });

  it('handles one day and no dates', () => {
    expect(inviteDates('2027-08-12', '2027-08-12')).toBe('12.08.2027');
    expect(inviteDates(null, null)).toBe('');
  });
});

describe('inviteMessage', () => {
  it('names the trip and its dates, with the join link', () => {
    const msg = inviteMessage({ name: 'טיול לגליל', start: '2027-04-10', end: '2027-04-12', code: 'AB 12', origin: 'https://example.org' });
    expect(msg.title).toBe('טיול לגליל');
    expect(msg.text).toContain('להצטרף לטיול לגליל (10–12.04.2027)');
    expect(msg.url).toBe('https://example.org/join?code=AB%2012');
  });

  it('works without a name or dates', () => {
    const msg = inviteMessage({ code: 'X', origin: 'https://example.org' });
    expect(msg.text).toContain('לטיול שלנו.');
    expect(msg.text).not.toContain('(');
  });
});

describe('sharing', () => {
  it('puts the text and the link in the WhatsApp message', () => {
    const url = whatsappUrl({ text: 'שלום', url: 'https://example.org/join?code=X' });
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.split('=').slice(1).join('='))).toBe('שלום\nhttps://example.org/join?code=X');
  });

  it('knows whether the phone share sheet exists', () => {
    expect(canShare({ share: () => {} })).toBe(true);
    expect(canShare({})).toBe(false);
    expect(canShare(null)).toBe(false);
  });
});
