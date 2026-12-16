const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const CalendarFeed = require('../models/CalendarFeed');
const { icsFeed, fold, escapeIcs } = require('../utils/ics');

const pathOf = (url) => new URL(url).pathname;

test('קובץ היומן: אירועים בשעה מקומית, יום שלם, ושורות קצרות', () => {
  const text = icsFeed({
    name: 'ההפלגה',
    url: 'https://example.com/schedule',
    now: new Date('2027-01-01T00:00:00Z'),
    events: [
      { id: 'a', title: 'ארוחת ערב, בפיאצה', date: '2027-08-17', time: '21:00', location: 'פירה' },
      { id: 'b', title: 'יום חופשי', date: '2027-08-18', allDay: true },
      { id: 'c', title: 'לילה', date: '2027-08-18', time: '23:30' },
    ],
  });
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(text, /X-WR-CALNAME:ההפלגה/);
  assert.match(text, /DTSTART:20270817T210000\r\nDTEND:20270817T220000/);
  assert.match(text, /SUMMARY:ארוחת ערב\\, בפיאצה/);
  assert.match(text, /DTSTART;VALUE=DATE:20270818\r\nDTEND;VALUE=DATE:20270819/);
  // שעה אחרי 23:00 מסתיימת ביום הבא
  assert.match(text, /DTEND:20270819T003000/);
  for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.equal(fold('א'.repeat(60)).split('\r\n').length, 2);
});

test('קובץ היומן: נקודה-פסיק, פסיק, לוכסן ושורה חדשה נשמרים כמו שהם', () => {
  // ביומנים, נקודה-פסיק בלי לוכסן לפניה מפרידה בין ערכים, וחלק מהטקסט היה נעלם
  assert.equal(escapeIcs('ארוחה; שתייה, קינוח'), 'ארוחה\\; שתייה\\, קינוח');
  assert.equal(escapeIcs('a\\b'), 'a\\\\b');
  assert.equal(escapeIcs('שורה\nשנייה'), 'שורה\\nשנייה');
});

test('כל אחד יוצר קישור אישי, והיומן מראה רק מה שהוא רואה באתר', async () => {
  const me = await signUp({ firstName: 'שירה', lastName: 'ברק' });
  const other = await signUp();
  await me.as('post', '/api/events').send({ type: 'all', title: 'ארוחה לכולם', date: '2027-08-17', time: '20:00' });
  await me.as('post', '/api/events').send({ type: 'personal', title: 'ספא שלי', date: '2027-08-18', time: '10:00' });
  await other.as('post', '/api/events').send({ type: 'personal', title: 'סוד של מישהו אחר', date: '2027-08-18', time: '11:00' });
  const skipped = await me.as('post', '/api/events').send({ type: 'all', title: 'לא מגיעה', date: '2027-08-19', time: '09:00' });
  await me.as('put', `/api/events/${skipped.body.id}/rsvp`).send({ status: 'no' });

  let status = await me.as('get', '/api/calendar-feed');
  assert.deepEqual(status.body, { active: false, createdAt: null, lastUsedAt: null });

  const made = await me.as('post', '/api/calendar-feed');
  assert.equal(made.status, 201);
  assert.match(made.body.url, /\/api\/calendar-feed\/[a-f0-9]{64}\.ics$/);
  // במסד נשמר רק ה-hash, לא הקוד שבקישור
  const saved = await CalendarFeed.find().lean();
  assert.equal(JSON.stringify(saved).includes(made.body.url.split('/').pop().slice(0, 64)), false);

  const feed = await api().get(pathOf(made.body.url));
  assert.equal(feed.status, 200);
  assert.match(feed.headers['content-type'], /text\/calendar/);
  const text = feed.text;
  assert.ok(text.includes('ארוחה לכולם'));
  assert.ok(text.includes('ספא שלי'));
  assert.equal(text.includes('סוד של מישהו אחר'), false);
  assert.equal(text.includes('לא מגיעה'), false);

  status = await me.as('get', '/api/calendar-feed');
  assert.equal(status.body.active, true);
  assert.ok(status.body.lastUsedAt);

  // קישור חדש מחליף את הקודם
  const again = await me.as('post', '/api/calendar-feed');
  assert.notEqual(again.body.url, made.body.url);
  assert.equal((await api().get(pathOf(made.body.url))).status, 404);
  assert.equal((await api().get(pathOf(again.body.url))).status, 200);

  // ביטול: הקישור מפסיק לעבוד
  await me.as('delete', '/api/calendar-feed');
  assert.equal((await api().get(pathOf(again.body.url))).status, 404);
});

test('בלי התחברות אי אפשר ליצור קישור, וקוד לא מוכר לא מחזיר כלום', async () => {
  assert.equal((await api().post('/api/calendar-feed')).status, 401);
  assert.equal((await api().get(`/api/calendar-feed/${'0'.repeat(64)}.ics`)).status, 404);
});
