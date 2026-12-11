// העברה חד-פעמית: הנתונים האישיים שהיו בקוד עד עכשיו (utils/cabins.js, utils/family.js,
// utils/trip.js ו-cruise-frontend/src/cabins.js) נכתבים למסד בהפעלה הבאה של השרת, רק מה שחסר שם.
// אחרי שהפריסה רצה פעם אחת, הקובץ הזה והקריאה אליו ב-server.js נמחקים, והנתונים נשארים רק במסד.
// (הם כבר היו בקוד הציבורי, ולכן ההעברה דרך הקובץ הזה לא חושפת שום דבר חדש)
const LEGACY_TRIP_DATA = {
  families: [
    { key: 'singer', label: 'משפחת זינגר', lastNames: ['סינגר', 'זינגר'] },
    { key: 'agayev', label: 'משפחת עגייב', lastNames: ['עגייב', 'עגיב', 'בן שהם', 'בן שוהם'] },
  ],
  cabins: [
    { number: '10545', type: 'interior', firstNames: ['שוקי', 'דניאל'] },
    { number: '10541', type: 'interior', firstNames: ['חיים', 'רחל'] },
    { number: '10543', type: 'interior', firstNames: ['גל', 'יובל'] },
    { number: '10558', type: 'balcony', firstNames: ['אורלי', 'עמית'] },
  ],
  flights: [
    {
      systemKey: 'flight-singer',
      family: 'singer',
      title: '✈️ טיסה לרומא · אל על LY385',
      date: '2027-08-12',
      time: '06:05',
      endTime: '08:45',
      location: 'נתב״ג (TLV) → רומא פיומיצ׳ינו (FCO)',
      description:
        'טיסת הבוקר של אל על לרומא.\nהמראה מנתב״ג ב-06:05 שעון ישראל, נחיתה בפיומיצ׳ינו ב-08:45 שעון רומא.\nכדאי להגיע לנתב״ג כשלוש שעות לפני ההמראה. השעות לפי לוח הטיסות הנוכחי, יש לוודא מול כרטיס הטיסה.',
    },
    {
      systemKey: 'flight-agayev',
      family: 'agayev',
      title: '✈️ טיסה לרומא · אל על LY383',
      date: '2027-08-12',
      time: '18:25',
      endTime: '21:05',
      location: 'נתב״ג (TLV) → רומא פיומיצ׳ינו (FCO)',
      description:
        'טיסת הערב של אל על לרומא.\nהמראה מנתב״ג ב-18:25 שעון ישראל, נחיתה בפיומיצ׳ינו ב-21:05 שעון רומא.\nכדאי להגיע לנתב״ג כשלוש שעות לפני ההמראה. השעות לפי לוח הטיסות הנוכחי, יש לוודא מול כרטיס הטיסה.',
    },
  ],
};

module.exports = { LEGACY_TRIP_DATA };
