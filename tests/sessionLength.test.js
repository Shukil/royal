// כמה זמן תקף טוקן של "השאר אותי מחובר" (middleware/auth.js). בלי מסד: רק החישוב והחתימה
process.env.JWT_SECRET = 'test-secret';

const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { rememberExpiry, signToken, COVER_UNTIL } = require('../middleware/auth');
const { TRIP_DAYS } = require('../utils/trip');

const DAY = 24 * 60 * 60 * 1000;
const at = (date) => Date.parse(`${date}T12:00:00Z`);
const first = TRIP_DAYS[0].date;
const last = TRIP_DAYS.at(-1).date;
const plusDays = (date, n) => new Date(at(date) + n * DAY).toISOString().slice(0, 10);

test('רחוק מהטיול: 30 יום', () => {
  const now = at('2027-01-10');
  assert.equal(rememberExpiry(now), now + 30 * DAY);
});

test('ההתחברות מכסה את כל הטיול גם למי שהתחבר או חידש מעט לפני', () => {
  // 13 ביולי: 30 יום היו נגמרים ביום הראשון של הטיול
  for (const now of [at(plusDays(first, -44)), at(plusDays(first, -30)), at(plusDays(first, -1)), at(first), at(last)]) {
    const exp = rememberExpiry(now);
    assert.ok(exp >= COVER_UNTIL, `נוצר ${new Date(now).toISOString()}, פג ${new Date(exp).toISOString()}`);
    assert.ok(exp >= now + 30 * DAY);
    // לא יותר מחודשיים
    assert.ok(exp - now <= 60 * DAY);
  }
  // 3 ימים אחרי הירידה מהספינה
  assert.ok(COVER_UNTIL >= at(last) + 2 * DAY);
});

test('לפני החלון ואחרי הטיול חוזרים ל-30 יום', () => {
  const before = at(plusDays(first, -50));
  assert.equal(rememberExpiry(before), before + 30 * DAY);
  const after = COVER_UNTIL + DAY;
  assert.equal(rememberExpiry(after), after + 30 * DAY);
});

test('signToken: הטוקן הארוך נחתם עם התאריך המחושב, והקצר ל-15 דקות', () => {
  const user = { _id: 'u1', tokenVersion: 2 };
  const now = Date.now();
  const long = jwt.verify(signToken(user, true, now), 'test-secret', { algorithms: ['HS256'] });
  assert.equal(long.r, true);
  assert.equal(long.v, 2);
  assert.ok(Math.abs(long.exp * 1000 - rememberExpiry(now)) < 2000);

  const short = jwt.verify(signToken(user, false), 'test-secret', { algorithms: ['HS256'] });
  assert.equal(short.r, false);
  assert.equal(short.exp - short.iat, 15 * 60);
});
