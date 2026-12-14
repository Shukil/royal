// ייצוא הטיול לקובץ אקסל (routes/admin.js, GET /api/admin/export): גיליון לכל נושא, שורה ראשונה כותרות.
// בלי טלפונים, מיילים, סיסמאות או פרטי דרכון: רק מה שצריך כדי לתכנן
const { UNASSIGNED } = require('./cabins');

const yesNo = (v) => (v ? 'כן' : 'לא');
const fullName = (u) => (u ? `${u.firstName} ${u.lastName}`.trim() : '');
const roleOf = (u) => (u.siteAdmin ? 'מנהל אתר' : u.tripAdmin ? 'מנהל טיול' : u.isAdmin ? 'מנהל משפחה' : 'משתתף');
const cabinOf = (u) => (u.cabinNumber && u.cabinNumber !== UNASSIGNED ? u.cabinNumber : '');

// users: [{ firstName, lastName, family, cabinNumber, isAdmin, tripAdmin, siteAdmin }]
// families: [{ key, label }], days: ימי הטיול, tasks: [{ title, due, assignee, done, doneBy, note }]
const exportSheets = ({ users = [], families = [], days = [], tasks = [] }) => {
  const label = new Map(families.map((f) => [f.key, f.label]));
  const names = new Map(users.map((u) => [String(u._id || u.id), fullName(u)]));

  const members = [
    ['שם פרטי', 'שם משפחה', 'משפחה', 'חדר', 'תפקיד'],
    ...users.map((u) => [u.firstName, u.lastName, label.get(u.family) || '', cabinOf(u), roleOf(u)]),
  ];

  const familyRows = [
    ['משפחה', 'כמה אנשים', 'חדרים', 'מי במשפחה'],
    ...families.map((f) => {
      const people = users.filter((u) => u.family === f.key);
      const cabins = [...new Set(people.map(cabinOf).filter(Boolean))].sort();
      return [f.label, people.length, cabins.join(', '), people.map(fullName).join(', ')];
    }),
  ];
  const loose = users.filter((u) => !u.family || !label.has(u.family));
  if (loose.length) familyRows.push(['בלי משפחה', loose.length, '', loose.map(fullName).join(', ')]);

  const schedule = [
    ['תאריך', 'מקום', 'יום בים', 'הגעה', 'יציאה', 'לחזור עד', 'הערה'],
    ...days.map((d) => [d.date, d.place || '', yesNo(d.sea), d.arrive || '', d.depart || '', d.boardBy || '', d.note || '']),
  ];

  const taskRows = [
    ['משימה', 'עד', 'למי', 'בוצעה', 'מי סימן', 'הערה'],
    ...tasks.map((t) => [
      t.title,
      t.due || '',
      t.assignee ? names.get(String(t.assignee)) || 'משתמש שנמחק' : 'כולם',
      yesNo(t.done),
      t.done ? t.doneBy || '' : '',
      t.note || '',
    ]),
  ];

  return [
    { name: 'משתתפים', rows: members },
    { name: 'משפחות', rows: familyRows },
    { name: 'לו״ז', rows: schedule },
    { name: 'משימות', rows: taskRows },
  ];
};

module.exports = { exportSheets };
