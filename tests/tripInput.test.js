const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTripInput, makeSlug } = require('../utils/tripInput');
const fileTrip = require('../utils/tripSchedule.json');

// הבדיקה של טיול שמנהל יוצר או עורך (utils/tripInput.js). בלי מסד

const cruise = { ...fileTrip, primary: true };
// מה שהמסך שולח: רק השדות שיש להם מקום במסך
const asSent = (trip) => ({
  name: trip.name,
  kind: trip.kind,
  ship: trip.ship,
  days: trip.days.map((d) => ({
    id: d.id, date: d.date, tz: d.tz, embark: d.embark, sea: d.sea,
    place: d.place, emoji: d.emoji, kicker: d.kicker, note: d.note, arrive: d.arrive, depart: d.depart, boardBy: d.boardBy,
  })),
});

const newTrip = (over = {}) => ({
  name: 'טיול לצפון',
  kind: 'land',
  days: [
    { date: '2028-04-10', tz: '+03:00', place: 'צפת', emoji: '🏔️' },
    { date: '2028-04-11', tz: '+03:00', place: 'הגליל', note: 'שורה ראשונה\nשורה שנייה' },
  ],
  ...over,
});

test('ההפלגה כמו שהיא, דרך המסך, נשמרת בדיוק כמו שהייתה (כולל מה שאין לו שדה במסך)', () => {
  const { trip, errors } = normalizeTripInput(asSent(cruise), cruise);
  assert.deepEqual(errors, []);
  assert.equal(trip.name, fileTrip.name);
  assert.equal(trip.ship, fileTrip.ship);
  assert.deepEqual(trip.days, fileTrip.days);
});

test('בטיול שמוצג באתר אפשר לשנות טקסט ושעות, והשאר נשאר', () => {
  const sent = asSent(cruise);
  const santorini = sent.days.find((d) => d.id === 'santorini');
  santorini.boardBy = '22:00';
  santorini.kicker = 'כותרת חדשה';
  // ניסיון לשנות תאריך, אזור זמן וסוג יום: נשאר כמו שהיה
  santorini.date = '2030-01-01';
  santorini.tz = '+05:00';
  santorini.sea = true;
  const { trip, errors } = normalizeTripInput(sent, cruise);
  assert.deepEqual(errors, []);
  const day = trip.days.find((d) => d.id === 'santorini');
  const before = fileTrip.days.find((d) => d.id === 'santorini');
  assert.equal(day.boardBy, '22:00');
  assert.equal(day.kicker, 'כותרת חדשה');
  assert.equal(day.date, before.date);
  assert.equal(day.tz, before.tz);
  assert.equal(day.sea, undefined);
  assert.equal(day.guide, before.guide);
  assert.equal(day.planMargin, before.planMargin);
});

test('בטיול שמוצג באתר אי אפשר להוסיף, למחוק או להזיז ימים, או לשנות את סוג הטיול', () => {
  const extra = asSent(cruise);
  extra.days.push({ date: '2027-08-23', tz: '+02:00', place: 'עוד יום' });
  assert.ok(normalizeTripInput(extra, cruise).errors.some((e) => e.includes('אי אפשר להוסיף')));

  const removed = asSent(cruise);
  removed.days = removed.days.filter((d) => d.id !== 'sea-1');
  assert.ok(normalizeTripInput(removed, cruise).errors.length);

  assert.ok(normalizeTripInput({ ...asSent(cruise), kind: 'flight' }, cruise).errors.some((e) => e.includes('סוג הטיול')));
});

test('בטיול שאינו מוצג באתר אי אפשר למחוק יום שיש בו אירוע או משימה קבועים', () => {
  const other = { ...cruise, primary: false };
  const sent = asSent(other);
  sent.days = sent.days.slice(0, 5);
  const { errors } = normalizeTripInput(sent, other);
  assert.ok(errors.some((e) => e.includes('אי אפשר למחוק את היום') && e.includes('המזוודות')), errors.join('\n'));
});

test('טיול חדש: ימים חדשים מקבלים id, והטקסט מנוקה', () => {
  const { trip, errors } = normalizeTripInput(newTrip({ name: '  טיול   לצפון ', ship: 'לא רלוונטי' }));
  assert.deepEqual(errors, []);
  assert.equal(trip.name, 'טיול לצפון');
  assert.equal(trip.kind, 'land');
  assert.equal(trip.ship, '');
  assert.deepEqual(trip.days.map((d) => d.id), ['day-1', 'day-2']);
  assert.equal(trip.days[1].note, 'שורה ראשונה\nשורה שנייה');
});

test('טיול חדש: שגיאות ברורות', () => {
  const errorsOf = (over) => normalizeTripInput(newTrip(over)).errors;
  assert.ok(errorsOf({ name: '' }).includes('יש לכתוב שם לטיול'));
  assert.ok(errorsOf({ kind: 'bus' }).some((e) => e.includes('סוג טיול')));
  assert.ok(errorsOf({ days: [] }).includes('יש להוסיף לפחות יום אחד לטיול'));
  assert.ok(errorsOf({ days: Array.from({ length: 61 }, (_, i) => ({ date: '2028-01-01', tz: '+02:00', i })) }).some((e) => e.includes('עד 60')));
  assert.ok(errorsOf({ days: [{ date: '2028-02-30', tz: '+02:00' }] }).some((e) => e.includes('התאריך')));
  assert.ok(errorsOf({ days: [{ date: '2028-02-03', tz: '+2' }] }).some((e) => e.includes('אזור הזמן')));
  assert.ok(errorsOf({ days: [{ date: '2028-02-03', tz: '+02:00' }, { date: '2028-02-05', tz: '+02:00' }] }).some((e) => e.includes('רצופים')));
  assert.ok(errorsOf({ days: [{ date: '2028-02-03', tz: '+02:00', note: 'x'.repeat(401) }] }).some((e) => e.includes('400')));
});

test('הפלגה חדשה: יום עלייה אחד, ושעות נמל בסדר הנכון', () => {
  const days = [
    { date: '2028-06-01', tz: '+02:00', place: 'ברצלונה', arrive: '10:00' },
    { date: '2028-06-02', tz: '+02:00', place: 'ברצלונה', embark: true, depart: '17:00', boardBy: '16:00', arrive: '08:00' },
    { date: '2028-06-03', tz: '+02:00', sea: true, arrive: '09:00' },
    { date: '2028-06-04', tz: '+02:00', place: 'מרסיי', arrive: '08:00', depart: '18:00', boardBy: '17:30' },
  ];
  const { trip, errors } = normalizeTripInput({ name: 'הפלגה בים התיכון', kind: 'cruise', ship: 'ספינה', days });
  assert.deepEqual(errors, []);
  assert.equal(trip.ship, 'ספינה');
  // שעות רק ביום העלייה ובימי הנמל. ביום העלייה אין שעת הגעה
  assert.equal(trip.days[0].arrive, undefined);
  assert.equal(trip.days[1].arrive, undefined);
  assert.equal(trip.days[2].arrive, undefined);
  assert.equal(trip.days[3].boardBy, '17:30');

  const bad = (change) => {
    const copy = days.map((d) => ({ ...d }));
    change(copy);
    return normalizeTripInput({ name: 'הפלגה', kind: 'cruise', days: copy }).errors;
  };
  assert.ok(bad((d) => { d[1].embark = false; }).some((e) => e.includes('יום העלייה')));
  assert.ok(bad((d) => { d[3].embark = true; }).some((e) => e.includes('יום עלייה אחד')));
  assert.ok(bad((d) => { d[0].sea = true; }).some((e) => e.includes('אחרי יום העלייה')));
  assert.ok(bad((d) => { d[3].boardBy = '19:00'; }).some((e) => e.includes('לפני שעת ההפלגה')));
  assert.ok(bad((d) => { d[3].arrive = '25:00'; }).some((e) => e.includes('שעת ההגעה לא תקינה')));
  assert.ok(bad((d) => { delete d[3].depart; }).some((e) => e.includes('צריך גם שעת הפלגה')));
});

test('בטיסה ובטיול בארץ אין שעות נמל ואין ימים בים', () => {
  const { trip, errors } = normalizeTripInput(newTrip({
    kind: 'flight',
    days: [{ date: '2028-04-10', tz: '+01:00', embark: true, sea: true, arrive: '10:00', depart: '12:00', boardBy: '11:00' }],
  }));
  assert.deepEqual(errors, []);
  assert.deepEqual(trip.days[0], { id: 'day-1', date: '2028-04-10', tz: '+01:00' });
});

test('מזהה לטיול חדש: סוג, שנה ואותיות אקראיות', () => {
  assert.match(makeSlug('flight', '2028-04-10'), /^flight-2028-[a-z0-9]{4}$/);
  assert.notEqual(makeSlug('land', '2028-04-10'), makeSlug('land', '2028-04-10'));
});

test('מספרי חירום: שורות ריקות נמחקות, מספר לא תקין או בלי תיאור נדחים', () => {
  const ok = normalizeTripInput(newTrip({
    emergency: { lines: [{ label: ' משטרה ', number: '100' }, {}, { label: 'שגרירות', number: '+30 210 670 5500', whatsapp: true }], note: ' שורה  אחת ' },
  }));
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.trip.emergency, {
    lines: [{ label: 'משטרה', number: '100', whatsapp: false }, { label: 'שגרירות', number: '+30 210 670 5500', whatsapp: true }],
    note: 'שורה אחת',
  });

  const bad = normalizeTripInput(newTrip({ emergency: { lines: [{ label: '', number: '101' }, { label: 'אמבולנס', number: 'מד"א' }] } }));
  assert.ok(bad.errors.includes('מספר חירום 1: יש לכתוב למה המספר (למשל משטרה)'));
  assert.ok(bad.errors.includes('מספר חירום 2: מספר הטלפון לא תקין'));

  // בעריכה בלי emergency נשאר מה שהיה
  const existing = { ...newTrip(), days: [], emergency: { lines: [{ label: 'משטרה', number: '100', whatsapp: false }], note: '' } };
  const kept = normalizeTripInput(newTrip(), existing);
  assert.deepEqual(kept.trip.emergency.lines, existing.emergency.lines);
});

test('מקום לתחזית מזג האוויר: נשמר, מתעגל, נמחק כששולחים ריק, ונשאר כשהמסך לא שולח אותו', () => {
  const sent = newTrip();
  sent.days[0] = { ...sent.days[0], lat: 32.964612, lon: 35.495996, weatherPlace: '  צפת,   ישראל ' };
  let { trip, errors } = normalizeTripInput(sent);
  assert.deepEqual(errors, []);
  assert.equal(trip.days[0].lat, 32.9646);
  assert.equal(trip.days[0].lon, 35.496);
  assert.equal(trip.days[0].weatherPlace, 'צפת, ישראל');
  assert.equal(trip.days[1].lat, undefined);

  const saved = { ...trip, _id: 'x' };
  const again = newTrip({ days: trip.days.map(({ lat, lon, weatherPlace, ...d }) => d) });
  ({ trip, errors } = normalizeTripInput(again, saved));
  assert.deepEqual(errors, []);
  assert.equal(trip.days[0].lat, 32.9646);

  const cleared = newTrip({ days: saved.days.map((d) => ({ ...d, lat: null, lon: null, weatherPlace: '' })) });
  ({ trip, errors } = normalizeTripInput(cleared, saved));
  assert.deepEqual(errors, []);
  assert.equal(trip.days[0].lat, undefined);
  assert.equal(trip.days[0].weatherPlace, undefined);

  const bad = newTrip();
  bad.days[0] = { ...bad.days[0], lat: 120, lon: 35 };
  assert.match(normalizeTripInput(bad).errors.join(' '), /המקום למזג האוויר לא תקין/);
});

test('מדינה ליום (לחגים הלאומיים): נשמרת באותיות קטנות, נמחקת כששולחים ריק, ונשארת כשהמסך לא שולח אותה', () => {
  const sent = newTrip();
  sent.days[0] = { ...sent.days[0], country: 'IT' };
  let { trip, errors } = normalizeTripInput(sent);
  assert.deepEqual(errors, []);
  assert.equal(trip.days[0].country, 'it');
  assert.equal(trip.days[1].country, undefined);

  const saved = { ...trip, _id: 'x' };
  ({ trip, errors } = normalizeTripInput(newTrip({ days: saved.days.map(({ country, ...d }) => d) }), saved));
  assert.deepEqual(errors, []);
  assert.equal(trip.days[0].country, 'it');

  ({ trip, errors } = normalizeTripInput(newTrip({ days: saved.days.map((d) => ({ ...d, country: '' })) }), saved));
  assert.deepEqual(errors, []);
  assert.equal(trip.days[0].country, undefined);

  const bad = newTrip();
  bad.days[0] = { ...bad.days[0], country: 'Italy' };
  assert.match(normalizeTripInput(bad).errors.join(' '), /המדינה לא תקינה/);
});

test('בהפלגה שלנו המדינות של הימים נשארות כשהמסך שולח אותן', () => {
  const { trip, errors } = normalizeTripInput(asSent(cruise), cruise);
  assert.deepEqual(errors, []);
  assert.equal(trip.days.find((d) => d.date === '2027-08-15').country, 'it');
});
