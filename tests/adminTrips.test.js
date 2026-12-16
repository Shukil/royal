const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, signUp } = require('./helpers');
const Trip = require('../models/Trip');
const TripMember = require('../models/TripMember');
const currentTrip = require('../utils/currentTrip');
const { migrateToTrips } = require('../utils/tripMigration');

// מסך ניהול הטיולים (routes/adminTrips.js): רק מנהלי אתר יוצרים ועורכים טיולים,
// טיול חדש לא משנה את מה שמוצג באתר, ובהפלגה (הטיול שמוצג) אפשר לשנות רק טקסט ושעות. הבדיקות רצות לפי הסדר

let siteAdmin;
const admin = async () => {
  siteAdmin ||= await signUp({ email: 'admin@test.com', firstName: 'מנהל', lastName: 'ראשי' });
  return siteAdmin;
};

const northTrip = {
  name: 'טיול לצפון',
  kind: 'land',
  days: [
    { date: '2028-04-10', tz: '+03:00', place: 'צפת', emoji: '🏔️' },
    { date: '2028-04-11', tz: '+03:00', place: 'הגליל' },
  ],
};

// מה שהמסך שולח בעריכה
const editable = (trip) => ({
  name: trip.name,
  kind: trip.kind,
  ship: trip.ship,
  version: trip.updatedAt,
  days: trip.days.map((d) => ({
    id: d.id, date: d.date, tz: d.tz, embark: d.embark, sea: d.sea,
    place: d.place, emoji: d.emoji, kicker: d.kicker, note: d.note, arrive: d.arrive, depart: d.depart, boardBy: d.boardBy,
  })),
});

test('לפני הכול: ההפלגה עוברת למסד כמו באתר האמיתי', async () => {
  await migrateToTrips({ apply: true });
  await currentTrip.load();
  assert.ok(currentTrip.id());
});

test('מי שאינו מנהל אתר לא רואה ולא עורך טיולים שאינם שלו', async () => {
  assert.equal((await api().get('/api/admin/trips')).status, 401);

  const user = await signUp();
  const list = await user.as('get', '/api/admin/trips');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.trips, []);
  assert.equal(list.body.siteAdmin, false);
  assert.equal((await user.as('get', '/api/auth/me')).body.user.isSiteAdmin, false);
  const cruiseId = String(currentTrip.id());
  assert.equal((await user.as('get', `/api/admin/trips/${cruiseId}`)).status, 404);
  assert.equal((await user.as('put', `/api/admin/trips/${cruiseId}`).send(northTrip)).status, 404);
  assert.equal((await user.as('post', `/api/admin/trips/${cruiseId}/join`)).status, 403);

  // מנהל משפחה בהפלגה הוא לא מנהל הטיול, ולכן גם הוא לא עורך אותה
  const famAdmin = await signUp();
  // אחרי המעבר המשפחה וההרשאות שמורות בחברות בטיול (models/TripMember.js)
  await TripMember.updateOne({ user: famAdmin.user.id }, { $set: { isAdmin: true, family: 'alon' } });
  assert.equal((await famAdmin.as('get', `/api/admin/trips/${cruiseId}`)).status, 404);
  assert.equal(await Trip.countDocuments(), 1);

  const boss = await admin();
  assert.equal((await boss.as('get', '/api/auth/me')).body.user.isSiteAdmin, true);
});

test('מנהל אתר רואה את ההפלגה כטיול שמוצג באתר', async () => {
  const boss = await admin();
  const res = await boss.as('get', '/api/admin/trips');
  assert.equal(res.status, 200);
  assert.equal(res.body.trips.length, 1);
  const [cruise] = res.body.trips;
  assert.equal(cruise.slug, 'odyssey-2027');
  assert.equal(cruise.primary, true);
  assert.equal(cruise.kind, 'cruise');
  assert.equal(cruise.start, '2027-08-12');
  assert.equal(cruise.end, '2027-08-22');
  assert.equal(cruise.dayCount, 11);
});

let northId;
test('טיול חדש נשמר, ולא משנה את הטיול שמוצג באתר', async () => {
  const boss = await admin();
  const before = (await boss.as('get', '/api/trip')).body.trip;

  const res = await boss.as('post', '/api/admin/trips').send(northTrip);
  assert.equal(res.status, 201);
  const trip = res.body.trip;
  northId = trip.id;
  assert.equal(trip.name, 'טיול לצפון');
  assert.equal(trip.kind, 'land');
  assert.equal(trip.primary, false);
  assert.match(trip.slug, /^land-2028-[a-z0-9]{4}$/);
  assert.deepEqual(trip.days.map((d) => d.id), ['day-1', 'day-2']);

  const saved = await Trip.findById(northId).lean();
  assert.equal(String(saved.createdBy), boss.user.id);

  assert.deepEqual((await boss.as('get', '/api/trip')).body.trip, before);
  const list = (await boss.as('get', '/api/admin/trips')).body.trips;
  assert.deepEqual(list.map((t) => t.primary), [true, false]);
  assert.equal(list[1].name, 'טיול לצפון');
});

test('טיול לא תקין לא נשמר, עם הודעה ברורה', async () => {
  const boss = await admin();
  const count = await Trip.countDocuments();
  const res = await boss.as('post', '/api/admin/trips').send({ ...northTrip, name: '' });
  assert.equal(res.status, 400);
  assert.equal(res.body.message, 'יש לכתוב שם לטיול');
  const cruise = await boss.as('post', '/api/admin/trips').send({ ...northTrip, kind: 'cruise' });
  assert.equal(cruise.status, 400);
  assert.ok(cruise.body.errors.includes('בהפלגה צריך לסמן את יום העלייה לספינה'));
  assert.equal(await Trip.countDocuments(), count);
});

test('עריכת טיול: שם חדש ויום נוסף, ושמירה כפולה מזוהה', async () => {
  const boss = await admin();
  const trip = (await boss.as('get', `/api/admin/trips/${northId}`)).body.trip;
  const body = editable(trip);
  body.name = 'טיול לגליל';
  body.days.push({ date: '2028-04-12', tz: '+03:00', place: 'הכנרת' });
  const res = await boss.as('put', `/api/admin/trips/${northId}`).send(body);
  assert.equal(res.status, 200);
  assert.equal(res.body.trip.name, 'טיול לגליל');
  assert.deepEqual(res.body.trip.days.map((d) => d.id), ['day-1', 'day-2', 'day-3']);
  assert.equal(res.body.trip.end, '2028-04-12');

  // שמירה מעותק ישן (מנהל אחר כבר שמר בינתיים)
  const stale = await boss.as('put', `/api/admin/trips/${northId}`).send({ ...body, name: 'שם אחר' });
  assert.equal(stale.status, 409);
  assert.equal((await Trip.findById(northId).lean()).name, 'טיול לגליל');
});

test('רשימת האריזה הבסיסית לפי סוג הטיול: בטיול בארץ בלי דרכון, ובהפלגה כמו קודם', async () => {
  const boss = await admin();
  const north = await boss.as('get', `/api/personal-checklist?trip=${northId}`);
  assert.equal(north.status, 200);
  assert.equal(north.body.isDefault, true);
  assert.ok(north.body.items.some((i) => i.text === 'תעודת זהות'));
  assert.ok(!north.body.items.some((i) => i.text.includes('דרכון')));

  const cruise = await boss.as('get', '/api/personal-checklist');
  assert.equal(cruise.body.items[0].text, 'דרכון (בתוקף 6 חודשים לפחות)');
  assert.ok(cruise.body.items.some((i) => i.text.includes('SetSail Pass')));
});

test('מספרי חירום לטיול: נשמרים, מגיעים לאתר של הטיול, ומספר לא תקין נדחה', async () => {
  const boss = await admin();
  const trip = (await boss.as('get', `/api/admin/trips/${northId}`)).body.trip;
  assert.deepEqual(trip.emergency, { lines: [], note: '' });

  const body = editable(trip);
  body.emergency = { lines: [{ label: 'המדריך', number: '050-1234567', whatsapp: true }, { label: '', number: '' }], note: 'נפגשים ליד האוטובוס' };
  const res = await boss.as('put', `/api/admin/trips/${northId}`).send(body);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.trip.emergency, { lines: [{ label: 'המדריך', number: '050-1234567', whatsapp: true }], note: 'נפגשים ליד האוטובוס' });

  const shown = (await boss.as('get', `/api/trip?trip=${northId}`)).body.trip;
  assert.equal(shown.emergency.lines[0].number, '050-1234567');

  // עריכה בלי emergency (מסך ישן) לא מוחקת את המספרים
  const again = editable(res.body.trip);
  again.version = res.body.trip.updatedAt;
  const kept = await boss.as('put', `/api/admin/trips/${northId}`).send(again);
  assert.equal(kept.status, 200);
  assert.equal(kept.body.trip.emergency.lines.length, 1);

  const bad = editable(kept.body.trip);
  bad.emergency = { lines: [{ label: 'משטרה', number: 'abc' }] };
  const refused = await boss.as('put', `/api/admin/trips/${northId}`).send(bad);
  assert.equal(refused.status, 400);
  assert.equal(refused.body.message, 'מספר חירום 1: מספר הטלפון לא תקין');
});

test('בהפלגה, הטיול שמוצג באתר, שינוי שעה נכנס מיד לאתר והשאר נשאר', async () => {
  const boss = await admin();
  const list = (await boss.as('get', '/api/admin/trips')).body.trips;
  const cruiseId = list.find((t) => t.primary).id;
  const cruise = (await boss.as('get', `/api/admin/trips/${cruiseId}`)).body.trip;
  const before = await Trip.findById(cruiseId).lean();

  const body = editable(cruise);
  body.days.find((d) => d.id === 'santorini').boardBy = '22:00';
  const res = await boss.as('put', `/api/admin/trips/${cruiseId}`).send(body);
  assert.equal(res.status, 200, JSON.stringify(res.body));

  const after = await Trip.findById(cruiseId).lean();
  assert.equal(after.primary, true);
  assert.equal(after.slug, before.slug);
  assert.deepEqual(after.systemEvents, before.systemEvents);
  assert.deepEqual(after.systemTasks, before.systemTasks);
  const santorini = after.days.find((d) => d.id === 'santorini');
  assert.equal(santorini.boardBy, '22:00');
  assert.equal(santorini.guide, 'santorini');
  assert.equal(santorini.planMargin, 90);
  const shown = (await boss.as('get', '/api/trip')).body.trip;
  assert.equal(shown.days.find((d) => d.id === 'santorini').boardBy, '22:00');

  // מחיקת יום בהפלגה: לא נשמרת
  const removed = editable(res.body.trip);
  removed.days = removed.days.filter((d) => d.id !== 'sea-1');
  const refused = await boss.as('put', `/api/admin/trips/${cruiseId}`).send(removed);
  assert.equal(refused.status, 400);

  // חזרה לשעה המקורית: ההפלגה זהה למה שהייתה (חוץ מתאריך העדכון ומי עדכן)
  const back = editable(res.body.trip);
  back.days.find((d) => d.id === 'santorini').boardBy = '22:30';
  assert.equal((await boss.as('put', `/api/admin/trips/${cruiseId}`).send(back)).status, 200);
  const restored = await Trip.findById(cruiseId).lean();
  assert.deepEqual(restored.days, before.days);
  assert.equal(restored.name, before.name);
  assert.equal(restored.ship, before.ship);
});

test('טיול שלא קיים', async () => {
  const boss = await admin();
  assert.equal((await boss.as('get', '/api/admin/trips/nope')).status, 404);
  assert.equal((await boss.as('get', '/api/admin/trips/64b000000000000000000000')).status, 404);
  assert.equal((await boss.as('put', '/api/admin/trips/64b000000000000000000000').send(northTrip)).status, 404);
});

test('כל אחד פותח טיול, נעשה מנהל הטיול, ורואה ועורך רק את הטיולים שלו', async () => {
  const dana = await signUp({ firstName: 'דנה' });
  const res = await dana.as('post', '/api/admin/trips').send({ ...northTrip, name: 'סופ״ש באילת' });
  assert.equal(res.status, 201);
  const id = res.body.trip.id;

  const member = await TripMember.findOne({ user: dana.user.id, trip: id }).lean();
  assert.equal(member.role, 'admin');
  // הטיול מופיע ב"הטיולים שלי" עם קוד הזמנה, כי דנה מנהלת אותו
  const mine = (await dana.as('get', '/api/trips')).body.trips.find((t) => t.id === id);
  assert.ok(mine.admin);
  assert.ok(mine.inviteCode);

  const list = (await dana.as('get', '/api/admin/trips')).body.trips;
  assert.deepEqual(list.map((t) => t.id), [id]);
  assert.equal(list[0].editable, true);

  const trip = (await dana.as('get', `/api/admin/trips/${id}`)).body.trip;
  const body = editable(trip);
  body.name = 'סופ״ש ארוך באילת';
  const saved = await dana.as('put', `/api/admin/trips/${id}`).send(body);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.trip.name, 'סופ״ש ארוך באילת');

  // מישהו אחר לא רואה את הטיול ולא עורך אותו
  const other = await signUp();
  assert.equal((await other.as('get', `/api/admin/trips/${id}`)).status, 404);
  assert.equal((await other.as('put', `/api/admin/trips/${id}`).send(body)).status, 404);
  // מנהל האתר רואה את כל הטיולים
  const all = (await (await admin()).as('get', '/api/admin/trips')).body.trips;
  assert.ok(all.some((t) => t.id === id));
});

test('את ההפלגה עורכים רק מנהלי האתר, גם כשיש לה מנהל טיול', async () => {
  const cruiseId = String(currentTrip.id());
  const helper = await signUp();
  await TripMember.updateOne({ user: helper.user.id, trip: cruiseId }, { $set: { role: 'admin' } });
  const list = (await helper.as('get', '/api/admin/trips')).body.trips;
  assert.deepEqual(list.map((t) => [t.id, t.editable]), [[cruiseId, false]]);
  const trip = (await helper.as('get', `/api/admin/trips/${cruiseId}`)).body.trip;
  const res = await helper.as('put', `/api/admin/trips/${cruiseId}`).send(editable(trip));
  assert.equal(res.status, 403);
});

test('אדם אחד פותח עד 20 טיולים', async () => {
  const busy = await signUp();
  await Trip.insertMany(Array.from({ length: 20 }, (_, i) => ({
    slug: `land-2028-x${i}`, name: `טיול ${i}`, kind: 'land', days: northTrip.days.map((d, j) => ({ ...d, id: `day-${j + 1}` })), createdBy: busy.user.id,
  })));
  const res = await busy.as('post', '/api/admin/trips').send(northTrip);
  assert.equal(res.status, 429);
});

test('מנהל הטיול בוחר אילו חלקים יש באתר של הטיול', async () => {
  const sections = require('../utils/tripSections.json');
  const owner = await signUp();
  const res = await owner.as('post', '/api/admin/trips').send({ ...northTrip, off: ['journal', 'shopping', 'nope', 'journal'] });
  assert.equal(res.status, 201);
  const id = res.body.trip.id;
  assert.deepEqual(res.body.trip.off, ['journal', 'shopping']);

  // עריכה בלי off (מסך ישן) משאירה את מה שנשמר
  const trip = (await owner.as('get', `/api/admin/trips/${id}`)).body.trip;
  const kept = await owner.as('put', `/api/admin/trips/${id}`).send(editable(trip));
  assert.equal(kept.status, 200);
  assert.deepEqual(kept.body.trip.off, ['journal', 'shopping']);

  // מחזירים את היומן
  const back = await owner.as('put', `/api/admin/trips/${id}`).send({ ...editable(kept.body.trip), off: ['shopping'] });
  assert.deepEqual(back.body.trip.off, ['shopping']);

  // אי אפשר לכבות את הכול
  const all = await owner.as('put', `/api/admin/trips/${id}`).send({ ...editable(back.body.trip), off: sections.map((s) => s.key) });
  assert.equal(all.status, 400);
  assert.equal(all.body.message, 'צריך להשאיר לפחות חלק אחד באתר');
});
