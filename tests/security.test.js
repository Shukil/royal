const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { api, signUp } = require('./helpers');
const User = require('../models/User');
const Event = require('../models/Event');
const currentTrip = require('../utils/currentTrip');
const { migrateToTrips } = require('../utils/tripMigration');
const { runInRequest, runInTrip } = require('../utils/tripContext');
const { corsOrigin } = require('../middleware/cors');

// הגנות כלליות של השרת: חיבור מוצפן, האתרים שמותר להם לפנות לשרת, אימות המייל בהרשמה,
// ונתוני טיול שלא נחשפים בבקשה בלי טיול. הבדיקות רצות לפי הסדר (בסוף הקובץ הטיול עובר למסד)

const hashOf = (token) => crypto.createHash('sha256').update(token).digest('hex');
const allowed = (check, origin) => new Promise((resolve) => check(origin, (err, ok) => resolve(ok)));

test('כל תשובה מבקשת מהדפדפן להשתמש רק בחיבור מוצפן', async () => {
  const res = await api().get('/api/health');
  assert.match(res.headers['strict-transport-security'], /max-age=31536000/);
});

test('רק האתר שהוגדר (ושרת הפיתוח) יכול לפנות לשרת, וגם בלי הגדרה השרת לא פתוח לכל אתר', async () => {
  const configured = corsOrigin({ NODE_ENV: 'test', CLIENT_URL: 'https://cruise.example/' });
  assert.equal(await allowed(configured, 'https://cruise.example'), true);
  assert.equal(await allowed(configured, 'https://evil.example'), false);
  assert.equal(await allowed(configured, 'http://localhost:5173'), true);
  // בלי Origin: אפליקציית יומן או בדיקת חיים, לא אתר
  assert.equal(await allowed(configured, undefined), true);

  const missing = corsOrigin({ NODE_ENV: 'test' });
  assert.equal(await allowed(missing, 'https://evil.example'), false);
  assert.equal(await allowed(missing, 'http://localhost:5173'), true);

  // דרך השרת עצמו: אתר זר לא מקבל אישור לקרוא את התשובה
  const res = await api().get('/api/health').set('Origin', 'https://evil.example');
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  const ours = await api().get('/api/health').set('Origin', 'https://cruise.example');
  assert.equal(ours.headers['access-control-allow-origin'], 'https://cruise.example');
});

test('הרשמה שולחת מייל אימות, והקישור מאמת את המייל', async () => {
  const email = 'new-person@test.com';
  const reg = await api().post('/api/auth/register')
    .send({ firstName: 'נועה', lastName: 'חדשה', email, password: 'secret123', inviteCode: 'Odyssey2027' });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.verifySent, true);

  const saved = await User.findOne({ email }).lean();
  assert.equal(saved.emailVerified, false);
  assert.ok(saved.verifyTokenHash);
  assert.ok(saved.verifyTokenExpires > new Date());

  const login = await api().post('/api/auth/login').send({ email, password: 'secret123' });
  assert.equal(login.body.user.emailVerified, false);

  // קישור שגוי
  assert.equal((await api().post('/api/auth/verify-email').send({ token: 'nope' })).status, 400);
  assert.equal((await api().post('/api/auth/verify-email').send({})).status, 400);

  // הקישור מהמייל (במסד נשמר רק ה-hash, אז מחליפים אותו בקוד ידוע)
  await User.updateOne({ email }, { $set: { verifyTokenHash: hashOf('good-token') } });
  const ok = await api().post('/api/auth/verify-email').send({ token: 'good-token' });
  assert.equal(ok.status, 200);
  const after = await User.findOne({ email }).lean();
  assert.equal(after.emailVerified, true);
  assert.equal(after.verifyTokenHash, undefined);
  // קישור שכבר שומש לא עובד שוב
  assert.equal((await api().post('/api/auth/verify-email').send({ token: 'good-token' })).status, 400);

  const me = await api().get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
  assert.equal(me.body.user.emailVerified, true);
});

test('קישור אימות שפג לא עובד, ואפשר לבקש קישור חדש', async () => {
  const person = await signUp({ verified: false });
  await User.updateOne({ email: person.email }, { $set: { verifyTokenHash: hashOf('old'), verifyTokenExpires: new Date(Date.now() - 1000) } });
  assert.equal((await api().post('/api/auth/verify-email').send({ token: 'old' })).status, 400);

  const again = await person.as('post', '/api/auth/resend-verification');
  assert.equal(again.status, 200);
  const saved = await User.findOne({ email: person.email }).lean();
  assert.notEqual(saved.verifyTokenHash, hashOf('old'));
  assert.ok(saved.verifyTokenExpires > new Date());

  // מי שכבר מאומת לא מקבל מייל נוסף
  const verified = await signUp();
  assert.equal((await verified.as('post', '/api/auth/resend-verification')).status, 400);
  // בלי התחברות
  assert.equal((await api().post('/api/auth/resend-verification')).status, 401);
});

test('מי שנרשם עם המייל של מנהל אתר מקבל את ההרשאות רק אחרי אימות המייל', async () => {
  const boss = await signUp({ email: 'admin@test.com', verified: false });
  assert.equal(boss.user.isSiteAdmin, false);
  assert.equal(boss.user.isAdmin, false);
  assert.equal((await boss.as('get', '/api/updates')).status, 404);

  await User.updateOne({ email: 'admin@test.com' }, { $set: { verifyTokenHash: hashOf('boss-token') } });
  assert.equal((await api().post('/api/auth/verify-email').send({ token: 'boss-token' })).status, 200);
  const me = await boss.as('get', '/api/auth/me');
  assert.equal(me.body.user.isSiteAdmin, true);
  assert.equal((await boss.as('get', '/api/updates')).status, 200);
});

test('איפוס סיסמה מהקישור במייל מאמת גם את המייל', async () => {
  const person = await signUp({ verified: false });
  await User.updateOne({ email: person.email }, { $set: { resetTokenHash: hashOf('reset-token'), resetTokenExpires: new Date(Date.now() + 60000) } });
  const res = await api().post('/api/auth/reset-password').send({ token: 'reset-token', password: 'another123' });
  assert.equal(res.status, 200);
  assert.equal((await User.findOne({ email: person.email }).lean()).emailVerified, true);
});

// ===== מכאן הטיול במסד =====

test('בקשה בלי טיול לא מגיעה לנתוני טיול, אלא אם ביקשה את כל הטיולים במפורש', async () => {
  await migrateToTrips({ apply: true });
  await currentTrip.load();
  assert.ok(currentTrip.id());

  // בתוך בקשה, בלי התחברות: נכשל במקום להחזיר את הנתונים של כל הטיולים.
  // שאילתה של mongoose רצה רק כשמחכים לה, ולכן exec() בתוך הבקשה
  await assert.rejects(runInRequest(() => Event.find().lean().exec()), { name: 'TripScopeError' });
  await assert.rejects(runInRequest(() => Event.countDocuments().exec()), { name: 'TripScopeError' });
  await assert.rejects(runInRequest(() => Event.aggregate([{ $match: {} }]).exec()), { name: 'TripScopeError' });
  await assert.rejects(runInRequest(() => Event.create({ type: 'all', title: 'בלי טיול', date: '2027-08-17' })), { name: 'TripScopeError' });
  await assert.rejects(runInRequest(() => Event.deleteMany({}).exec()), { name: 'TripScopeError' });

  // עם allTrips, בתוך הקשר של טיול, או מחוץ לבקשה (הפעלת השרת, סקריפטים): עובד
  assert.ok(Array.isArray(await runInRequest(() => Event.find().setOptions({ allTrips: true }).lean().exec())));
  const trip = currentTrip.primaryTrip();
  assert.ok(Array.isArray(await runInRequest(() => runInTrip(trip, () => Event.find().lean().exec()))));
  assert.ok(Array.isArray(await Event.find().lean()));
});

test('הקישור ליומן והנתיבים המחוברים ממשיכים לעבוד כשהטיול במסד', async () => {
  const me = await signUp({ firstName: 'דנה', lastName: 'יומן' });
  const made = await me.as('post', '/api/events').send({ type: 'all', title: 'ארוחה במסד', date: '2027-08-17', time: '20:00' });
  assert.equal(made.status, 201);
  assert.equal((await me.as('get', '/api/events')).status, 200);

  const feed = await me.as('post', '/api/calendar-feed');
  assert.equal(feed.status, 201);
  const ics = await api().get(new URL(feed.body.url).pathname);
  assert.equal(ics.status, 200);
  assert.ok(ics.text.includes('ארוחה במסד'));

  // קישור לא מוכר: עדיין 404, לא שגיאת שרת
  assert.equal((await api().get(`/api/calendar-feed/${'a'.repeat(64)}.ics`)).status, 404);
});
