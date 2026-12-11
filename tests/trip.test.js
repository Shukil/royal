const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  TRIP_DAYS, TRIP_RANGE, CRUISE_RANGE, PORT_DAYS, PLAN_DAYS, SYSTEM_EVENTS, SYSTEM_TASKS, dayById,
} = require('../utils/trip');

// לוח ימי הטיול (utils/tripSchedule.json) הוא המקור היחיד לתאריכים. האתר בודק את הצד שלו
// ב-cruise-frontend/src/tripDays.test.js. בדיקות בלי מסד, כך שאין צורך ב-helpers
const DAY = 24 * 60 * 60 * 1000;
const TIME_RE = /^\d{2}:\d{2}$/;

test('ימי הטיול: id ייחודי, תאריכים רצופים ואזור זמן תקין', () => {
  assert.equal(new Set(TRIP_DAYS.map((d) => d.id)).size, TRIP_DAYS.length);
  for (const [i, d] of TRIP_DAYS.entries()) {
    assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/, d.id);
    assert.match(d.tz, /^[+-]\d{2}:\d{2}$/, d.id);
    if (i) assert.equal(Date.parse(d.date) - Date.parse(TRIP_DAYS[i - 1].date), DAY, d.id);
  }
});

test('בכל יום עם שעת חזרה לספינה: מגיעים, חוזרים ומפליגים בסדר הנכון', () => {
  for (const d of TRIP_DAYS.filter((x) => x.boardBy)) {
    for (const t of [d.arrive, d.boardBy, d.depart].filter(Boolean)) assert.match(t, TIME_RE, d.id);
    assert.ok(d.depart && d.boardBy < d.depart, d.id);
    if (d.arrive) assert.ok(d.arrive < d.boardBy, d.id);
    assert.ok(!d.sea, d.id);
  }
});

test('יום עלייה אחד, לפני ימי הים, והטווחים נגזרים מהלוח', () => {
  const embark = TRIP_DAYS.filter((d) => d.embark);
  assert.equal(embark.length, 1);
  const first = TRIP_DAYS.findIndex((d) => d.sea);
  assert.ok(TRIP_DAYS.indexOf(embark[0]) < first);
  assert.deepEqual(CRUISE_RANGE, { min: embark[0].date, max: TRIP_DAYS.at(-1).date });
  assert.deepEqual(TRIP_RANGE, { min: '2027-07-29', max: '2027-08-22' });
  assert.deepEqual(PORT_DAYS, ['2027-08-15', '2027-08-17', '2027-08-18', '2027-08-19', '2027-08-21']);
  assert.deepEqual(PLAN_DAYS, TRIP_DAYS.filter((d) => !d.sea).map((d) => d.date));
});

test('המשימות והאירועים הקבועים נופלים על ימי הטיול הנכונים', () => {
  const due = Object.fromEntries(SYSTEM_TASKS.map((t) => [t.systemKey, t.due]));
  assert.deepEqual(due, { 'pack-for-boarding': '2027-08-14', 'tender-tickets': '2027-08-17', 'luggage-out': '2027-08-21' });
  const start = SYSTEM_EVENTS.find((e) => e.systemKey === 'cruise-start');
  assert.equal(start.date, dayById('embark').date);
  assert.equal(start.time, dayById('embark').depart);
  assert.throws(() => dayById('no-such-day'));
});
