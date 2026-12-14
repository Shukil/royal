const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const drive = require('../utils/drive');
const JournalPhoto = require('../models/JournalPhoto');
const JournalNote = require('../models/JournalNote');

// Google Drive מוחלף בבדיקות בזיכרון: מה שהועלה, מה שנמחק, ומה שמוחזר בהורדה
const DAY = '2027-08-17';
const jpeg = (fill, size = 40) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, fill)]);
let stored;
let deleted;
let failNext;
let exchanged;
beforeEach(async () => {
  stored = new Map();
  deleted = [];
  failNext = null;
  exchanged = [];
  await JournalPhoto.deleteMany({});
  await JournalNote.deleteMany({});
});
let nextId = 0;
drive.isConnected = async () => true;
drive.uploadPhoto = async ({ date, name, buffer, thumb }) => {
  if (failNext && failNext(thumb)) throw new drive.DriveError('unavailable', 'Google Drive לא זמין כרגע');
  const id = `drive-${++nextId}`;
  stored.set(id, { date, name, buffer, thumb: Boolean(thumb) });
  return id;
};
drive.deletePhoto = async (id) => {
  deleted.push(id);
  stored.delete(id);
};
drive.downloadPhoto = async (id) => {
  const file = stored.get(id);
  return file ? new Response(file.buffer, { headers: { 'content-length': String(file.buffer.length) } }) : null;
};
drive.exchangeCode = async (args) => {
  exchanged.push(args);
};

const upload = (user, { date = DAY, caption = '', tags = [], thumb = jpeg(1, 10), full = jpeg(2, 60), thumbBytes } = {}) => user
  .as('post', '/api/journal/photos')
  .query({ date, caption, tags: tags.join(','), thumbBytes: thumbBytes ?? thumb.length })
  .set('Content-Type', 'image/jpeg')
  .send(Buffer.concat([thumb, full]));

test('הטוקן של Drive נשמר מוצפן ונפתח בחזרה', () => {
  const packed = drive._encrypt('1//refresh-token');
  assert.ok(!packed.includes('refresh'));
  assert.equal(drive._decrypt(packed), '1//refresh-token');
});

test('רק מנהל אתר מחבר את היומן ל-Drive, ו-Google מחזיר אותו לאתר', async () => {
  const admin = await signUp({ firstName: 'שוקי', email: 'admin@test.com' });
  const member = await signUp({ firstName: 'דנה' });

  const info = await member.as('get', '/api/journal/info');
  assert.equal(info.status, 200);
  assert.equal(info.body.connected, true);
  assert.equal(info.body.canConnect, false);
  assert.ok(info.body.people.some((p) => p.id === member.user.id && p.name.startsWith('דנה')));
  assert.equal((await admin.as('get', '/api/journal/info')).body.canConnect, true);

  assert.equal((await member.as('get', '/api/journal/drive/connect')).status, 403);
  delete process.env.GOOGLE_CLIENT_ID;
  const missing = await admin.as('get', '/api/journal/drive/connect');
  assert.equal(missing.status, 503);
  assert.equal(missing.body.code, 'not_configured');

  process.env.GOOGLE_CLIENT_ID = 'client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
  const connect = await admin.as('get', '/api/journal/drive/connect');
  assert.equal(connect.status, 200);
  const url = new URL(connect.body.url);
  assert.equal(url.hostname, 'accounts.google.com');
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.match(url.searchParams.get('redirect_uri'), /\/api\/journal\/drive\/callback$/);
  const state = url.searchParams.get('state');

  const back = await api().get('/api/journal/drive/callback').query({ code: 'the-code', state });
  assert.equal(back.status, 302);
  assert.equal(back.headers.location, 'https://cruise.example/journal?drive=connected');
  assert.equal(exchanged.length, 1);
  assert.equal(exchanged[0].code, 'the-code');
  assert.equal(String(exchanged[0].userId), admin.user.id);

  // state מזויף, או ביטול אצל Google
  const forged = await api().get('/api/journal/drive/callback').query({ code: 'x', state: 'nope' });
  assert.equal(forged.headers.location, 'https://cruise.example/journal?drive=failed');
  const cancelled = await api().get('/api/journal/drive/callback').query({ error: 'access_denied', state });
  assert.equal(cancelled.headers.location, 'https://cruise.example/journal?drive=cancelled');
  assert.equal(exchanged.length, 1);
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
});

test('העלאת תמונה עם תיוג, והצגה לפי יום ולפי אדם', async () => {
  const me = await signUp({ firstName: 'נועה' });
  const friend = await signUp({ firstName: 'יואב' });

  const res = await upload(me, { caption: 'שקיעה באויה', tags: [friend.user.id, me.user.id, 'not-an-id'] });
  assert.equal(res.status, 201);
  const { photo } = res.body;
  assert.equal(photo.caption, 'שקיעה באויה');
  assert.deepEqual(photo.tags.map((t) => t.id).sort(), [friend.user.id, me.user.id].sort());
  assert.equal(photo.by.id, me.user.id);
  assert.equal(photo.canEdit, true);

  // שני קבצים ב-Drive: הגדול בתיקייה של היום, והקטן בתיקיית הקטנות
  const files = [...stored.values()];
  assert.equal(files.length, 2);
  assert.ok(files.some((f) => !f.thumb && f.buffer.length === 64 && f.date === DAY && f.name.includes('נועה')));
  assert.ok(files.some((f) => f.thumb && f.buffer.length === 14));

  const day = await friend.as('get', `/api/journal/day/${DAY}`);
  assert.equal(day.status, 200);
  assert.equal(day.body.photos.length, 1);
  assert.equal(day.body.photos[0].canEdit, false);
  const tagged = await friend.as('get', `/api/journal/person/${friend.user.id}`);
  assert.equal(tagged.body.photos.length, 1);
  assert.equal((await me.as('get', '/api/journal/info')).body.counts[DAY], 1);

  // הקובץ עצמו, בקישור חתום ובלי התחברות
  const image = await api().get(`/api${photo.full}`).buffer(true);
  assert.equal(image.status, 200);
  assert.equal(image.headers['content-type'], 'image/jpeg');
  assert.match(image.headers['cache-control'], /private/);
  assert.equal(image.body.length, 64);
  assert.equal((await api().get(`/api${photo.thumb}`).buffer(true)).body.length, 14);
  assert.equal((await api().get(`/api${photo.full.replace(/sig=[^&]+/, 'sig=forged')}`)).status, 403);
  assert.equal((await api().get(`/api/journal/photos/${photo.id}/full`)).status, 403);

  assert.equal((await api().get(`/api/journal/day/${DAY}`)).status, 401);
});

test('העלאה לא תקינה נדחית, ותקלה ב-Drive לא משאירה קובץ יתום', async () => {
  const me = await signUp();
  assert.equal((await upload(me, { date: '2027-09-01' })).status, 400);
  assert.equal((await upload(me, { thumbBytes: 0 })).status, 400);
  assert.equal((await upload(me, { full: Buffer.from('not an image at all') })).status, 400);
  assert.equal((await upload(me, { caption: 'א'.repeat(201) })).status, 400);
  assert.equal((await upload(me, { full: jpeg(3, 6 * 1024 * 1024) })).status, 413);

  failNext = (thumb) => thumb;
  const res = await upload(me);
  assert.equal(res.status, 503);
  assert.equal(res.body.code, 'unavailable');
  assert.equal(stored.size, 0);
  assert.equal(deleted.length, 1);
  assert.equal(await JournalPhoto.countDocuments(), 0);
});

test('רק מי שהעלה משנה ומוחק, והמחיקה יורדת גם מ-Drive', async () => {
  const me = await signUp();
  const other = await signUp();
  const { photo } = (await upload(me)).body;

  assert.equal((await other.as('put', `/api/journal/photos/${photo.id}`).send({ caption: 'שלי' })).status, 403);
  const edited = await me.as('put', `/api/journal/photos/${photo.id}`).send({ caption: 'בנמל', tags: [other.user.id] });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.photo.caption, 'בנמל');
  assert.deepEqual(edited.body.photo.tags.map((t) => t.id), [other.user.id]);
  assert.equal((await me.as('put', `/api/journal/photos/${photo.id}`).send({ tags: 'x' })).status, 400);

  assert.equal((await other.as('delete', `/api/journal/photos/${photo.id}`)).status, 403);
  assert.equal((await me.as('delete', `/api/journal/photos/${photo.id}`)).status, 200);
  assert.equal(deleted.length, 2);
  assert.equal(stored.size, 0);
  assert.equal((await me.as('delete', `/api/journal/photos/${photo.id}`)).status, 404);
  assert.equal((await me.as('put', '/api/journal/photos/bad-id').send({})).status, 404);
});

test('השורה של היום: אחת לכל משתתף, וטקסט ריק מוחק אותה', async () => {
  const me = await signUp({ firstName: 'מיכל' });
  const other = await signUp({ firstName: 'רון' });

  let res = await me.as('put', `/api/journal/notes/${DAY}`).send({ text: 'הים הכי כחול שראיתי' });
  assert.equal(res.status, 200);
  await me.as('put', `/api/journal/notes/${DAY}`).send({ text: 'הים הכי כחול שראיתי אי פעם' });
  res = await other.as('put', `/api/journal/notes/${DAY}`).send({ text: 'גלידה בפירה' });
  assert.deepEqual(res.body.notes.map((n) => n.text), ['הים הכי כחול שראיתי אי פעם', 'גלידה בפירה']);
  assert.ok(res.body.notes[0].name.startsWith('מיכל'));

  res = await me.as('put', `/api/journal/notes/${DAY}`).send({ text: '  ' });
  assert.deepEqual(res.body.notes.map((n) => n.text), ['גלידה בפירה']);
  assert.equal((await me.as('put', `/api/journal/notes/${DAY}`).send({ text: 'א'.repeat(281) })).status, 400);
  assert.equal((await me.as('put', '/api/journal/notes/2027-01-01').send({ text: 'x' })).status, 404);
  assert.equal((await me.as('put', `/api/journal/notes/${DAY}`).send({})).status, 400);
  assert.equal((await me.as('get', `/api/journal/day/${DAY}`)).body.notes.length, 1);
});

test('ספר הזיכרונות מחזיר רק ימים עם תמונות או שורות, לפי סדר הטיול', async () => {
  const dana = await signUp({ firstName: 'דנה' });
  const yossi = await signUp({ firstName: 'יוסי' });
  assert.equal((await upload(dana, { date: DAY, caption: 'שקיעה', tags: [yossi.user.id] })).status, 201);
  assert.equal((await yossi.as('put', '/api/journal/notes/2027-08-16').send({ text: 'יום ראשון בים' })).status, 200);

  const book = await dana.as('get', '/api/journal/book');
  assert.equal(book.status, 200);
  assert.deepEqual(book.body.days.map((d) => d.date), ['2027-08-16', DAY]);
  assert.equal(book.body.days[0].notes[0].text, 'יום ראשון בים');
  assert.equal(book.body.days[0].photos.length, 0);
  const [photo] = book.body.days[1].photos;
  assert.equal(photo.caption, 'שקיעה');
  assert.ok(photo.tags[0].name.startsWith('יוסי'));
  assert.match(photo.full, /^\/journal\/photos\/.+\/full\?exp=\d+&sig=/);

  assert.equal((await api().get('/api/journal/book')).status, 401);
});

test('תמונת היום: כל אחד בוחר תמונה אחת לכל יום, ורואים רק כמה בחרו', async () => {
  const noa = await signUp({ firstName: 'נועה' });
  const dan = await signUp({ firstName: 'דן' });
  const first = (await upload(noa, { caption: 'ראשונה' })).body.photo;
  const second = (await upload(dan, { caption: 'שנייה' })).body.photo;
  const otherDay = (await upload(dan, { date: '2027-08-18' })).body.photo;
  assert.equal(first.votes, 0);
  assert.equal(first.myVote, false);

  let res = await noa.as('put', `/api/journal/photos/${second.id}/vote`).send({ vote: true });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.photos.map((p) => [p.id, p.votes, p.myVote]), [[first.id, 0, false], [second.id, 1, true]]);

  // בחירה בתמונה אחרת באותו יום מעבירה את הבחירה, ובחירה ביום אחר לא נוגעת בה
  await noa.as('put', `/api/journal/photos/${otherDay.id}/vote`).send({ vote: true });
  res = await noa.as('put', `/api/journal/photos/${first.id}/vote`).send({ vote: true });
  assert.deepEqual(res.body.photos.map((p) => [p.votes, p.myVote]), [[1, true], [0, false]]);
  await dan.as('put', `/api/journal/photos/${first.id}/vote`).send({});
  res = await dan.as('get', `/api/journal/day/${DAY}`);
  assert.deepEqual(res.body.photos.map((p) => [p.votes, p.myVote]), [[2, true], [0, false]]);
  assert.equal('voters' in res.body.photos[0], false);
  assert.equal((await dan.as('get', '/api/journal/day/2027-08-18')).body.photos[0].votes, 1);

  // ביטול
  res = await noa.as('put', `/api/journal/photos/${first.id}/vote`).send({ vote: false });
  assert.deepEqual(res.body.photos.map((p) => p.votes), [1, 0]);

  assert.equal((await noa.as('put', '/api/journal/photos/not-an-id/vote').send({ vote: true })).status, 404);
  assert.equal((await api().put(`/api/journal/photos/${first.id}/vote`).send({ vote: true })).status, 401);
});
