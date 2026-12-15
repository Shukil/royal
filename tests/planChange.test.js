const { test } = require('node:test');
const assert = require('node:assert/strict');
const { planChange, shortDate } = require('../utils/planChange');

const base = { start: '10:00', end: '12:00', title: 'שייט', who: '', booked: false, note: '', link: '' };

test('שינוי שעה, שם, הזמנה ופרטים', () => {
  assert.equal(planChange(base, { ...base, start: '11:00', end: '' }), 'השעה עכשיו 11:00 (במקום 10:00–12:00)');
  assert.equal(planChange(base, { ...base, title: 'שייט שקיעה', booked: true }), 'השם עכשיו "שייט שקיעה" · הוזמן ✓');
  assert.equal(planChange({ ...base, booked: true }, base), 'סומן שעוד לא הוזמן');
  assert.equal(planChange(base, { ...base, note: 'להביא כובע' }), 'הפרטים עודכנו');
});

test('בלי שינוי אין התראה', () => {
  assert.equal(planChange(base, { ...base }), null);
  assert.equal(planChange({ ...base, note: undefined }, { ...base, note: '' }), null);
});

test('תאריך קצר', () => {
  assert.equal(shortDate('2027-08-17'), '17.08');
});
