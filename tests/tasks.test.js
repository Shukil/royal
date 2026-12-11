const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const Task = require('../models/Task');
const { seedSystemTasks } = require('../routes/tasks');
const { SYSTEM_TASKS } = require('../utils/trip');

// המשימות הקבועות של הטיול, כמו שהשרת יוצר כשהוא עולה
before(async () => {
  await seedSystemTasks();
});

const task = (extra = {}) => ({ title: 'להזמין העברה לנמל', due: '2027-08-01', note: '', ...extra });
const findTask = (body, title) => body.tasks.find((t) => t.title === title);

test('המשימות דורשות התחברות', async () => {
  assert.equal((await api().get('/api/tasks')).status, 401);
  assert.equal((await api().post('/api/tasks').send(task())).status, 401);
});

test('הרשימה כוללת את המשימות הקבועות ואת כל הנוסעים', async () => {
  const user = await signUp({ firstName: 'אור', lastName: 'אלון' });
  const res = await user.as('get', '/api/tasks');
  assert.equal(res.status, 200);
  assert.equal(res.body.me, user.user.id);
  const me = res.body.people.find((p) => p.id === user.user.id);
  assert.equal(me.name, 'אור אלון');
  assert.equal(me.family, 'alon');

  const system = res.body.tasks.filter((t) => t.system);
  assert.equal(system.length, SYSTEM_TASKS.length);
  for (const t of system) {
    assert.equal(t.createdBy, null);
    assert.equal(t.createdByName, 'הטיול');
    assert.equal(t.done, false);
  }
  // ממוינות לפי תאריך יעד
  const dues = res.body.tasks.map((t) => t.due);
  assert.deepEqual(dues, [...dues].sort());
});

test('הוספת משימה עם אחראי/ת', async () => {
  const user = await signUp({ firstName: 'שירה' });
  const helper = await signUp();
  const res = await user.as('post', '/api/tasks').send(task({ title: '  לבדוק ביטוח  ', assignee: helper.user.id, note: 'עד סוף החודש' }));
  assert.equal(res.status, 201);
  const created = findTask(res.body, 'לבדוק ביטוח');
  assert.ok(created);
  assert.equal(created.assignee, helper.user.id);
  assert.equal(created.note, 'עד סוף החודש');
  assert.equal(created.createdBy, user.user.id);
  assert.equal(created.createdByName, 'שירה בדיקות');
  assert.equal(created.system, false);

  // בלי אחראי/ת = לכולם
  const open = await user.as('post', '/api/tasks').send(task({ title: 'משימה לכולם' }));
  assert.equal(findTask(open.body, 'משימה לכולם').assignee, null);
});

test('משימה לא תקינה לא נשמרת', async () => {
  const user = await signUp();
  const bad = [
    task({ title: '' }),
    task({ title: 'א'.repeat(151) }),
    task({ note: 'א'.repeat(501) }),
    task({ due: '' }),
    task({ due: '1.8.2027' }),
    task({ due: '2027-13-01' }),
    // תאריך שלא קיים בלוח השנה
    task({ due: '2027-02-30' }),
    task({ due: '2027-04-31' }),
    task({ assignee: 'not-an-id' }),
    task({ assignee: '0123456789abcdef01234567' }),
  ];
  for (const body of bad) {
    const res = await user.as('post', '/api/tasks').send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
  }
  const list = await user.as('get', '/api/tasks');
  assert.ok(!list.body.tasks.some((t) => t.createdBy === user.user.id));
});

test('כל אחד יכול לסמן משימה כבוצעה ולבטל', async () => {
  const owner = await signUp();
  const other = await signUp({ firstName: 'מאיה', lastName: 'ברק' });
  const { body } = await owner.as('post', '/api/tasks').send(task({ title: 'לסמן' }));
  const { id } = findTask(body, 'לסמן');

  const done = await other.as('put', `/api/tasks/${id}`).send({ done: true });
  assert.equal(done.status, 200);
  const marked = findTask(done.body, 'לסמן');
  assert.equal(marked.done, true);
  assert.equal(marked.doneBy, 'מאיה ברק');
  assert.ok(marked.doneAt);

  const undone = await owner.as('put', `/api/tasks/${id}`).send({ done: false });
  const cleared = findTask(undone.body, 'לסמן');
  assert.equal(cleared.done, false);
  assert.equal(cleared.doneBy, '');
  assert.equal(cleared.doneAt, undefined);

  // גם משימה קבועה של הטיול
  const system = body.tasks.find((t) => t.system);
  const sys = await other.as('put', `/api/tasks/${system.id}`).send({ done: true });
  assert.equal(sys.status, 200);
  assert.equal(sys.body.tasks.find((t) => t.id === system.id).done, true);
});

test('עריכת תאריך או אחראי/ת מאפסת את התזכורת, ועריכה אחרת לא', async () => {
  const user = await signUp();
  const helper = await signUp();
  const { body } = await user.as('post', '/api/tasks').send(task({ title: 'תזכורת' }));
  const { id } = findTask(body, 'תזכורת');
  const reminded = new Date('2027-07-30T08:00:00Z');
  const remind = () => Task.updateOne({ _id: id }, { remindedAt: reminded });
  const remindedAt = async () => (await Task.findById(id).lean()).remindedAt;

  await remind();
  const sameDue = await user.as('put', `/api/tasks/${id}`).send(task({ title: 'תזכורת', note: 'הערה חדשה' }));
  assert.equal(sameDue.status, 200);
  assert.equal(findTask(sameDue.body, 'תזכורת').note, 'הערה חדשה');
  assert.deepEqual(await remindedAt(), reminded);

  await user.as('put', `/api/tasks/${id}`).send(task({ title: 'תזכורת', due: '2027-08-05' }));
  assert.equal(await remindedAt(), null);

  await remind();
  await user.as('put', `/api/tasks/${id}`).send(task({ title: 'תזכורת', due: '2027-08-05', assignee: helper.user.id }));
  assert.equal(await remindedAt(), null);

  // עריכה לא תקינה נדחית
  const bad = await user.as('put', `/api/tasks/${id}`).send(task({ title: 'תזכורת', due: '2027-02-30' }));
  assert.equal(bad.status, 400);
  assert.equal((await Task.findById(id).lean()).due, '2027-08-05');
});

test('מחיקה: רק מי שהוסיף, ומשימה קבועה לא נמחקת', async () => {
  const owner = await signUp();
  const other = await signUp();
  const { body } = await owner.as('post', '/api/tasks').send(task({ title: 'למחוק' }));
  const { id } = findTask(body, 'למחוק');

  assert.equal((await other.as('delete', `/api/tasks/${id}`)).status, 403);
  const system = body.tasks.find((t) => t.system);
  assert.equal((await owner.as('delete', `/api/tasks/${system.id}`)).status, 403);

  const del = await owner.as('delete', `/api/tasks/${id}`);
  assert.equal(del.status, 200);
  assert.equal(findTask(del.body, 'למחוק'), undefined);

  assert.equal((await owner.as('delete', `/api/tasks/${id}`)).status, 404);
  assert.equal((await owner.as('delete', '/api/tasks/not-an-id')).status, 404);
  assert.equal((await owner.as('put', '/api/tasks/not-an-id').send({ done: true })).status, 404);
  assert.equal((await owner.as('put', `/api/tasks/${id}`).send({ done: true })).status, 404);
});

test('המשימות הקבועות נוצרות פעם אחת, וסימון נשמר כשהשרת עולה שוב', async () => {
  const user = await signUp();
  const [first] = SYSTEM_TASKS;
  const sys = await Task.findOne({ systemKey: first.systemKey }).lean();
  await user.as('put', `/api/tasks/${sys._id}`).send({ done: true });

  await seedSystemTasks();
  assert.equal(await Task.countDocuments({ systemKey: { $exists: true } }), SYSTEM_TASKS.length);
  assert.equal((await Task.findById(sys._id).lean()).done, true);
});
