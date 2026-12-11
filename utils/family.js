// השוואת שמות משפחה: מקף ורווחים כפולים לא משנים (למשל "בן-דוד" ו"בן דוד").
// המשפחות עצמן, ושמות המשפחה של כל אחת, נשמרים במסד (utils/families.js, models/Family.js)
const normalizeName = (s) => String(s || '').replace(/[-־]/g, ' ').replace(/\s+/g, ' ').trim();

module.exports = { normalizeName };
