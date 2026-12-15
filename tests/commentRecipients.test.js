const { test } = require('node:test');
const assert = require('node:assert/strict');
const { commentRecipients, commentPreview } = require('../utils/commentRecipients');

test('אירוע לכל הטיול: יוצר, מגיעים ואולי, מי שהגיב ומי שמגיבים לו, בלי הכותב', () => {
  const to = commentRecipients({
    type: 'all',
    createdBy: 'a',
    rsvps: [{ user: 'b', status: 'yes' }, { user: 'c', status: 'maybe' }, { user: 'd', status: 'no' }],
    commenters: ['e', 'w'],
    parentAuthor: 'f',
    author: 'w',
  });
  assert.deepEqual(to.sort(), ['a', 'b', 'c', 'e', 'f']);
});

test('אירוע קבוע בלי יוצר ובלי אישורים: אף אחד', () => {
  assert.deepEqual(commentRecipients({ type: 'all', author: 'w', commenters: ['w'] }), []);
});

test('אירוע משפחתי או למוזמנים: כל המוזמנים חוץ מהכותב', () => {
  assert.deepEqual(commentRecipients({ type: 'family', audience: ['a', 'b', 'w'], author: 'w' }), ['a', 'b']);
  assert.deepEqual(commentRecipients({ type: 'custom', audience: ['a'], parentAuthor: 'a', author: 'w' }), ['a']);
});

test('תחילת התגובה בהתראה', () => {
  assert.equal(commentPreview('דנה', 'נפגשים\nבלובי'), 'דנה: נפגשים בלובי');
  const long = commentPreview('דנה', 'א'.repeat(200));
  assert.equal(long.length, 'דנה: '.length + 80);
  assert.ok(long.endsWith('…'));
});
