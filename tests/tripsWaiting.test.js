const { test } = require('node:test');
const assert = require('node:assert/strict');
const { signUp } = require('./helpers');
const currentTrip = require('../utils/currentTrip');
const { migrateToTrips } = require('../utils/tripMigration');

// "הטיולים שלי" (routes/trips.js): לכל טיול פעיל, מה מחכה לי בו. סקרים פתוחים שעוד לא הצבעתי בהם,
// ומשימות פתוחות שמוטלות עליי, כל טיול בנפרד. הבדיקות רצות לפי הסדר

const northTrip = {
  name: 'טיול לצפון',
  kind: 'land',
  days: [
    { date: '2099-04-10', tz: '+03:00', place: 'צפת' },
    { date: '2099-04-11', tz: '+03:00', place: 'הגליל' },
  ],
};

const waitingOf = async (who, tripId) => (await who.as('get', '/api/trips')).body.trips.find((t) => t.id === tripId).waiting;

let owner;
let friend;
let north;
let cruiseId;

test('לפני הכול: ההפלגה במסד, וטיול חדש עם שני משתתפים', async () => {
  await migrateToTrips({ apply: true });
  await currentTrip.load();
  cruiseId = String(currentTrip.id());
  owner = await signUp({ firstName: 'מארגנת' });
  friend = await signUp({ firstName: 'חבר' });
  const res = await owner.as('post', '/api/admin/trips').send(northTrip);
  north = res.body.trip.id;
  const code = (await owner.as('get', '/api/trips')).body.trips.find((t) => t.id === north).inviteCode;
  assert.equal((await friend.as('post', '/api/trips/join').send({ code })).status, 201);
  assert.deepEqual(await waitingOf(friend, north), { polls: 0, tasks: 0 });
});

test('סקר פתוח ומשימה עליי מופיעים רק בטיול שלהם, ונעלמים כשמצביעים ומסמנים', async () => {
  const poll = await owner.as('post', `/api/polls?trip=${north}`).send({ question: 'איפה ישנים?', options: ['צימר', 'מלון'] });
  assert.ok(poll.status < 300, JSON.stringify(poll.body));
  const task = await owner.as('post', `/api/tasks?trip=${north}`).send({ title: 'להביא אוהל', due: '2099-04-01', assignee: friend.user.id });
  assert.ok(task.status < 300, JSON.stringify(task.body));

  assert.deepEqual(await waitingOf(friend, north), { polls: 1, tasks: 1 });
  // בהפלגה לא מחכה כלום
  assert.deepEqual(await waitingOf(friend, cruiseId), { polls: 0, tasks: 0 });
  // המשימה של החבר לא נספרת אצל המארגנת
  assert.equal((await waitingOf(owner, north)).tasks, 0);

  const pollId = (await friend.as('get', `/api/polls?trip=${north}`)).body.polls[0].id;
  const voted = await friend.as('put', `/api/polls/${pollId}/vote?trip=${north}`).send({ option: 0 });
  assert.ok(voted.status < 300, JSON.stringify(voted.body));
  const taskId = (await friend.as('get', `/api/tasks?trip=${north}`)).body.tasks.find((t) => t.title === 'להביא אוהל').id;
  assert.ok((await friend.as('put', `/api/tasks/${taskId}?trip=${north}`).send({ done: true })).status < 300);

  assert.deepEqual(await waitingOf(friend, north), { polls: 0, tasks: 0 });
});
