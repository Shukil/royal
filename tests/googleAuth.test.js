const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
const { api, signUp } = require('./helpers');
const User = require('../models/User');
const { setKeysForTests } = require('../utils/googleAuth');

// מפתח מומצא במקום המפתחות של גוגל, כדי לחתום ID tokens לבדיקה
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
setKeysForTests([{ ...publicKey.export({ format: 'jwk' }), kid: 'test-key', alg: 'RS256', use: 'sig' }]);

const part = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
let counter = 0;
const googleToken = (claims = {}, { key = privateKey, header = { alg: 'RS256', kid: 'test-key', typ: 'JWT' } } = {}) => {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: 'https://accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    sub: `google-${++counter}`,
    email: `g${counter}@gmail.test`,
    email_verified: true,
    given_name: 'יעל',
    family_name: 'גוגל',
    iat: now,
    exp: now + 3600,
    ...claims,
  };
  const data = `${part(header)}.${part(payload)}`;
  return { credential: `${data}.${crypto.sign('RSA-SHA256', Buffer.from(data), key).toString('base64url')}`, ...payload };
};
const google = (body) => api().post('/api/auth/google').send(body);
const me = (token) => api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);

test('האתר מקבל את מזהה הגוגל מהשרת', async () => {
  const res = await api().get('/api/auth/google-config');
  assert.equal(res.status, 200);
  assert.equal(res.body.clientId, process.env.GOOGLE_CLIENT_ID);
});

test('טוקן שלא נחתם על ידי גוגל לאתר שלנו נדחה', async () => {
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const bad = [
    googleToken({}, { key: other }).credential, // חתימה של מפתח אחר
    googleToken({ aud: 'someone-else' }).credential, // הונפק לאתר אחר
    googleToken({ iss: 'https://evil.example' }).credential,
    googleToken({ exp: Math.floor(Date.now() / 1000) - 600 }).credential, // פג
    googleToken({}, { header: { alg: 'none', kid: 'test-key' } }).credential,
    'not-a-token',
    undefined,
  ];
  for (const credential of bad) {
    const res = await google({ credential, inviteCode: 'Odyssey2027' });
    assert.equal(res.status, 400, String(credential).slice(0, 20));
    assert.equal(res.body.token, undefined);
  }
  // מייל שגוגל לא אימת לא פותח ולא מחבר חשבון
  const unverified = await google({ credential: googleToken({ email_verified: false }).credential, inviteCode: 'Odyssey2027' });
  assert.equal(unverified.status, 400);
});

test('בלי חשבון ובלי קוד הזמנה: מסבירים איך נרשמים', async () => {
  const { credential, email } = googleToken();
  const res = await google({ credential });
  assert.equal(res.status, 404);
  assert.equal(res.body.code, 'GOOGLE_NO_ACCOUNT');
  assert.match(res.body.message, new RegExp(email));
  assert.equal(await User.exists({ email }), null);

  const wrongCode = await google({ credential, inviteCode: 'guess' });
  assert.equal(wrongCode.status, 403);
});

test('הרשמה עם גוגל וקוד הזמנה, ואז התחברות עם אותו חשבון', async () => {
  const { credential, email, sub } = googleToken({ given_name: 'רון', family_name: 'אלון' });
  const res = await google({ credential, inviteCode: ' odyssey2027 ', remember: true });
  assert.equal(res.status, 201);
  assert.equal(res.body.created, true);
  assert.ok(res.body.token);
  // השם מגוגל קובע את הניחוש של החדר והמשפחה, כמו בהרשמה הרגילה
  assert.equal(res.body.user.name, 'רון אלון');
  assert.equal(res.body.user.family, 'alon');
  // גוגל כבר אימת את המייל, ואין סיסמה
  assert.equal(res.body.user.emailVerified, true);
  assert.equal(res.body.user.hasPassword, false);
  assert.equal(res.body.user.googleLinked, true);
  assert.equal((await me(res.body.token)).status, 200);

  const saved = await User.findOne({ email }).lean();
  assert.equal(saved.googleId, sub);
  assert.equal(saved.password, undefined);

  // התחברות שנייה: בלי קוד, לאותו חשבון
  const again = await google({ credential: googleToken({ sub, email }).credential });
  assert.equal(again.status, 200);
  assert.equal(again.body.created, false);
  assert.equal(String(again.body.user.id), String(saved._id));
  assert.equal(await User.countDocuments({ email }), 1);

  // אין סיסמה: התחברות עם סיסמה נכשלת כמו סיסמה שגויה, והחלפת סיסמה מפנה ל"שכחתי סיסמה"
  const login = await api().post('/api/auth/login').send({ email, password: '' });
  assert.equal(login.status, 400);
  const change = await api().put('/api/auth/password').set('Authorization', `Bearer ${again.body.token}`)
    .send({ currentPassword: 'x', newPassword: 'another123' });
  assert.equal(change.status, 400);
  assert.match(change.body.message, /שכחתי סיסמה/);

  // איפוס סיסמה מהמייל יוצר סיסמה, ואז אפשר להתחבר גם בה
  await User.updateOne({ email }, { $set: {
    resetTokenHash: crypto.createHash('sha256').update('google-reset').digest('hex'),
    resetTokenExpires: new Date(Date.now() + 60000),
  } });
  const reset = await api().post('/api/auth/reset-password').send({ token: 'google-reset', password: 'newpass123' });
  assert.equal(reset.status, 200);
  const withPassword = await api().post('/api/auth/login').send({ email, password: 'newpass123' });
  assert.equal(withPassword.status, 200);
  assert.equal(withPassword.body.user.hasPassword, true);
});

test('בחשבון גוגל בלי שם משפחה, השם מהטופס', async () => {
  const { credential } = googleToken({ family_name: undefined });
  const missing = await google({ credential, inviteCode: 'Odyssey2027' });
  assert.equal(missing.status, 400);

  const filled = await google({ credential, inviteCode: 'Odyssey2027', firstName: 'מיכל', lastName: 'בדיקה' });
  assert.equal(filled.status, 201);
  assert.equal(filled.body.user.name, 'מיכל בדיקה');
});

test('משתמש קיים עם אותו מייל: גוגל מתחבר לחשבון שלו', async () => {
  const existing = await signUp({ firstName: 'דנה', lastName: 'קיימת' });
  const { credential, sub } = googleToken({ email: existing.email.toUpperCase() });
  const res = await google({ credential, inviteCode: 'Odyssey2027' });
  assert.equal(res.status, 200);
  assert.equal(res.body.created, false);
  assert.equal(String(res.body.user.id), String(existing.user.id));
  assert.equal(res.body.user.hasPassword, true);

  // הסיסמה נשארת, וגם הטוקנים הקיימים
  const login = await api().post('/api/auth/login').send({ email: existing.email, password: existing.password });
  assert.equal(login.status, 200);
  assert.equal((await me(existing.token)).status, 200);
  assert.equal((await User.findOne({ email: existing.email }).lean()).googleId, sub);

  // חשבון גוגל אחר עם אותו מייל לא נכנס לחשבון
  const other = await google({ credential: googleToken({ email: existing.email }).credential });
  assert.equal(other.status, 400);
});

test('מי שנרשם עם המייל ולא אימת אותו מאבד את החשבון לבעל המייל', async () => {
  // מישהו נרשם עם המייל של אחר ולא אישר את הקישור. בעל המייל מתחבר עם גוגל
  const squatter = await signUp({ verified: false });
  const res = await google({ credential: googleToken({ email: squatter.email }).credential });
  assert.equal(res.status, 200);
  assert.equal(res.body.user.emailVerified, true);
  assert.equal(res.body.user.hasPassword, false);

  // הסיסמה של ההרשמה כבר לא עובדת, והמכשירים שהיו מחוברים התנתקו
  const login = await api().post('/api/auth/login').send({ email: squatter.email, password: squatter.password });
  assert.equal(login.status, 400);
  assert.equal((await me(squatter.token)).status, 401);
  assert.equal((await me(res.body.token)).status, 200);
});

test('בלי GOOGLE_CLIENT_ID הכפתור לא מוצג והנתיב סגור', async () => {
  const saved = process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_ID;
  try {
    assert.equal((await api().get('/api/auth/google-config')).body.clientId, null);
    assert.equal((await google({ credential: 'x' })).status, 503);
  } finally {
    process.env.GOOGLE_CLIENT_ID = saved;
  }
});
