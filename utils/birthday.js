// ימי הולדת בטיול: כל אחד שומר רק את היום והחודש (MM-DD), בלי שנה ובלי גיל.
// מי שבטיול רואה רק ימי הולדת שיוצאים באחד מימי הטיול (routes/birthdays.js)
const DAY_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAX_DAY = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const validBirthday = (value) => {
  const m = DAY_RE.exec(String(value ?? ''));
  return Boolean(m) && Number(m[2]) <= MAX_DAY[Number(m[1]) - 1];
};

const leapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// היום (MM-DD) שבו חוגגים בשנה מסוימת: מי שנולד ב-29.02 חוגג ב-28.02 בשנה שאינה מעוברת
const celebratedOn = (birthday, year) => (birthday === '02-29' && !leapYear(year) ? '02-28' : birthday);

// [{ date, name }] לפי סדר הימים, לכל משתמש שיום ההולדת שלו יוצא באחד מימי הטיול
const birthdaysInTrip = (users, trip) => {
  const list = [];
  for (const day of trip?.days || []) {
    const year = Number(day.date.slice(0, 4));
    const mmdd = day.date.slice(5);
    for (const u of users) {
      if (validBirthday(u.birthday) && celebratedOn(u.birthday, year) === mmdd) {
        list.push({ date: day.date, name: `${u.firstName} ${u.lastName}`.trim(), firstName: u.firstName });
      }
    }
  }
  return list;
};

module.exports = { validBirthday, celebratedOn, birthdaysInTrip };
