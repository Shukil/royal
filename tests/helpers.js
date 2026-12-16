// עזרים לבדיקות: מסד MongoDB זמני בזיכרון, והאפליקציה עצמה (app.js) בלי שרת אמיתי.
// כל קובץ בדיקות רץ בתהליך נפרד, עם מסד נקי משלו
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.INVITE_CODE = 'Odyssey2027';
process.env.CLIENT_URL = 'https://cruise.example';
process.env.ADMIN_EMAILS = 'admin@test.com';
delete process.env.SMTP_HOST;
delete process.env.VAPID_PUBLIC_KEY;

const { before, after } = require('node:test');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const app = require('../app');

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  // ההפלגה כטיול הראשי במסד, כמו שהשרת עושה בהפעלה (server.js)
  await require('../utils/primaryTrip').ensurePrimaryTrip();
  await require('../utils/currentTrip').load();
  // נתוני הטיול לדוגמה (משפחות, חדרים וטיסות מומצאים), כמו שהשרת האמיתי מקבל מהמסד
  await require('../utils/tripData').importTripData(require('../trip-data.example.json'));
  await require('../utils/families').setupFamilies();
  await require('../routes/events').seedSystemEvents();
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

const api = () => request(app);

let counter = 0;
// נרשם ומתחבר. מחזיר את הטוקן, פרטי המשתמש ופונקציה לבקשות מחוברות.
// verified: כאילו אישר את הקישור מהמייל (ברירת המחדל, כמו רוב המשתמשים). false: עוד לא אישר
const signUp = async ({ firstName = 'בודק', lastName = 'בדיקות', email, password = 'secret123', verified = true } = {}) => {
  const mail = email || `user${++counter}@test.com`;
  const reg = await api().post('/api/auth/register').send({ firstName, lastName, email: mail, password, inviteCode: 'Odyssey2027' });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status} ${JSON.stringify(reg.body)}`);
  if (verified) await require('../models/User').updateOne({ email: mail }, { $set: { emailVerified: true } });
  const login = await api().post('/api/auth/login').send({ email: mail, password });
  if (login.status !== 200) throw new Error(`login failed: ${login.status}`);
  const { token, user } = login.body;
  const as = (method, url) => api()[method](url).set('Authorization', `Bearer ${token}`);
  return { token, user, email: mail, password, as };
};

// משנה את הפרטים של משתמשים בהפלגה (משפחה, חדר, מנהל משפחה), כמו מנהל בדף ניהול המשפחות.
// who: מזהה, מייל, או רשימה שלהם
const setMember = async (who, fields) => {
  const User = require('../models/User');
  const TripMember = require('../models/TripMember');
  const ids = await Promise.all([].concat(who).map(async (x) => (
    String(x).includes('@') ? (await User.findOne({ email: x }).select('_id').lean())._id : x
  )));
  const trip = require('../utils/currentTrip').primaryTrip()._id;
  await TripMember.updateMany({ trip, user: { $in: ids } }, { $set: fields });
};

module.exports = { api, signUp, setMember };
