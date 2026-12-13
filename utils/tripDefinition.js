// בדיקה של טיול (מהמסד או מ-utils/tripSchedule.json) לפני שהשרת עובד איתו.
// טיול שלא עובר את הבדיקה לא נטען, והשרת ממשיך עם מה שהיה לו (utils/currentTrip.js)
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TZ_RE = /^[+-]\d{2}:\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

const validateTrip = (trip) => {
  const errors = [];
  if (!trip || typeof trip !== 'object') return ['אין טיול'];
  if (!trip.name) errors.push('חסר שם לטיול');
  const days = Array.isArray(trip.days) ? trip.days : [];
  if (!days.length) errors.push('אין ימים בטיול');
  const ids = new Set();
  days.forEach((d, i) => {
    const label = d?.id || `days[${i}]`;
    if (!d?.id) errors.push(`days[${i}]: חסר id`);
    else if (ids.has(d.id)) errors.push(`${label}: id כפול`);
    ids.add(d?.id);
    if (!DATE_RE.test(d?.date || '')) errors.push(`${label}: תאריך לא תקין`);
    if (!TZ_RE.test(d?.tz || '')) errors.push(`${label}: אזור זמן לא תקין`);
    for (const key of ['arrive', 'depart', 'boardBy']) {
      if (d?.[key] && !TIME_RE.test(d[key])) errors.push(`${label}: ${key} לא תקין`);
    }
    if (d?.boardBy && (!d.depart || d.boardBy >= d.depart)) errors.push(`${label}: שעת החזרה צריכה להיות לפני ההפלגה`);
    if (i && DATE_RE.test(d?.date || '') && Date.parse(d.date) - Date.parse(days[i - 1].date) !== DAY_MS) {
      errors.push(`${label}: הימים צריכים להיות רצופים`);
    }
  });
  if (days.filter((d) => d?.embark).length > 1) errors.push('יותר מיום עלייה אחד');
  for (const item of [...(trip.systemEvents || []), ...(trip.systemTasks || [])]) {
    if (!ids.has(item.day)) errors.push(`${item.systemKey}: אין יום בשם ${item.day}`);
  }
  return errors;
};

// מה שהשרת שומר מהטיול: אובייקט רגיל, בלי שדות של mongoose
const plainTrip = (trip) => {
  const t = typeof trip.toObject === 'function' ? trip.toObject() : trip;
  return {
    _id: t._id ? String(t._id) : null,
    slug: t.slug,
    name: t.name,
    kind: t.kind || 'cruise',
    ship: t.ship || '',
    days: (t.days || []).map((d) => ({ ...d })),
    systemEvents: (t.systemEvents || []).map((e) => ({ ...e })),
    systemTasks: (t.systemTasks || []).map((e) => ({ ...e })),
    // מספרי החירום שמנהלי האתר הוסיפו לטיול (routes/trip.js שולח אותם לאתר)
    emergency: {
      lines: (t.emergency?.lines || []).map((l) => ({ label: l.label, number: l.number, whatsapp: Boolean(l.whatsapp) })),
      note: t.emergency?.note || '',
    },
    updatedAt: t.updatedAt ? new Date(t.updatedAt).toISOString() : null,
    // לא נשלח לאתר (routes/trip.js בוחר שדות): רק מנהלים רואים אותו
    inviteCode: t.inviteCode || null,
  };
};

module.exports = { validateTrip, plainTrip };
