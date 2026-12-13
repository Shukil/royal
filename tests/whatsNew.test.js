const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const User = require('../models/User');
const PlanItem = require('../models/PlanItem');
const Event = require('../models/Event');
const Poll = require('../models/Poll');
const Task = require('../models/Task');
const JournalPhoto = require('../models/JournalPhoto');
const { readSince } = require('../routes/whatsNew');

// כל השמות והמשפחות כאן מומצאים (trip-data.example.json)
const inFamily = async (family, fields) => {
  const u = await signUp(fields);
  await User.updateOne({ _id: u.user.id }, { family });
  return u;
};
const HOUR = 60 * 60 * 1000;
const DATE = '2027-08-15';

test('shows what others added since the last visit, only what the user can see', async () => {
  const dana = await inFamily('alon', { firstName: 'דנה', lastName: 'אלון' });
  const roni = await inFamily('barak', { firstName: 'רון', lastName: 'ברק' });
  const since = new Date(Date.now() - 1000).toISOString();

  // ישן מדי: לפני הביקור הקודם
  await Task.create({ title: 'ישנה', due: DATE, createdBy: dana.user.id, createdAt: new Date(Date.now() - 2 * HOUR) });
  // של דנה, ורון רואה אותם
  await PlanItem.create({ date: DATE, start: '10:00', title: 'סיור באקרופוליס', createdBy: 'דנה אלון' });
  await Event.create({ title: 'ארוחה משותפת', date: DATE, time: '20:00', type: 'all', createdBy: dana.user.id });
  await Poll.create({ question: 'איפה אוכלים?', options: ['פיצה', 'סושי'], audience: 'all', createdBy: dana.user.id });
  await Task.create({ title: 'להזמין מונית', due: DATE, createdBy: dana.user.id });
  await JournalPhoto.create({ date: DATE, user: dana.user.id, driveId: 'd', thumbId: 't', caption: 'שקיעה' });
  // של דנה, אבל רון לא רואה אותם (המשפחה של דנה, או רק לה)
  await Event.create({ title: 'רק לדנה', date: DATE, time: '09:00', type: 'personal', createdBy: dana.user.id });
  await Poll.create({ question: 'למשפחה בלבד', options: ['כן', 'לא'], audience: 'family', family: 'alon', createdBy: dana.user.id });
  // קבוע של הטיול, בלי מי שיצר
  await Task.create({ title: 'משימה קבועה', due: DATE, createdBy: null, systemKey: 'test-fixed' });

  const res = await roni.as('get', `/api/whats-new?since=${encodeURIComponent(since)}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.plan.count, 1);
  assert.deepEqual(res.body.plan.latest, [{ title: 'סיור באקרופוליס', date: DATE }]);
  assert.equal(res.body.events.count, 1);
  assert.equal(res.body.events.latest[0].title, 'ארוחה משותפת');
  assert.equal(res.body.polls.count, 1);
  assert.equal(res.body.polls.latest[0].title, 'איפה אוכלים?');
  assert.equal(res.body.tasks.count, 1);
  assert.equal(res.body.tasks.latest[0].title, 'להזמין מונית');
  assert.equal(res.body.photos.count, 1);

  // מה שדנה עצמה הוסיפה לא מופיע אצלה
  const own = await dana.as('get', `/api/whats-new?since=${encodeURIComponent(since)}`);
  for (const kind of ['plan', 'events', 'polls', 'tasks', 'photos']) assert.equal(own.body[kind].count, 0, kind);
});

test('needs a valid time from the past, and looks back at most 14 days', async () => {
  const user = await signUp();
  assert.equal((await api().get('/api/whats-new?since=2027-01-01')).status, 401);
  assert.equal((await user.as('get', '/api/whats-new')).status, 400);
  assert.equal((await user.as('get', '/api/whats-new?since=nonsense')).status, 400);
  assert.equal((await user.as('get', `/api/whats-new?since=${new Date(Date.now() + HOUR).toISOString()}`)).status, 400);

  const now = Date.parse('2027-08-20T12:00:00Z');
  assert.equal(readSince('2027-08-20T10:00:00Z', now).toISOString(), '2027-08-20T10:00:00.000Z');
  assert.equal(readSince('2027-06-01T00:00:00Z', now).toISOString(), '2027-08-06T12:00:00.000Z');
});
