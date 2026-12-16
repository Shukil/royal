const crypto = require('crypto');
const { validateTrip } = require('./tripDefinition');

// בדיקה וניקוי של טיול שמנהל אתר יוצר או עורך (routes/adminTrips.js), לפני שהוא נשמר במסד.
// בלי מסד ובלי express, כדי שאפשר יהיה לבדוק (tests/tripInput.test.js).
//
// מה שנשלח: { name, kind, ship, days: [{ id?, date, tz, embark?, sea?, place, emoji, kicker, note, arrive, depart, boardBy, lat?, lon?, weatherPlace?, country? }] }.
// יום עם id של יום שכבר קיים בטיול נשאר אותו יום: מה שאין לו שדה במסך (מדריך, מזג אוויר, מדינה...) נשמר כמו שהוא.
// יום בלי id הוא יום חדש, ומקבל id משלו.
//
// הטיול שמוצג באתר (primary) הוא ההפלגה, והאתר בנוי סביב הימים שלה (רומא, סנטוריני...). לכן בו אפשר לשנות
// רק את מה שמוצג (שמות, טקסטים ושעות), ולא את סוג הטיול, את הימים עצמם, את התאריכים או את אזורי הזמן:
// הלו"ז, התוכניות והתזכורות שמורים לפי תאריך, ודפים באתר מחפשים ימים לפי ה-id שלהם
const KINDS = ['cruise', 'flight', 'land'];
const KIND_LABELS = { cruise: 'הפלגה', flight: 'טיסה', land: 'טיול בארץ' };
const MAX_DAYS = 60;
// החלקים של האתר שמנהל הטיול יכול לכבות (אותה רשימה שהאתר מציג בטופס)
const SECTION_KEYS = new Set(require('./tripSections.json').map((s) => s.key));

const LIMITS = { name: 80, ship: 60, place: 60, weatherPlace: 80, emoji: 8, kicker: 80, note: 400, emergencyLabel: 60, emergencyNote: 600 };
const MAX_EMERGENCY_LINES = 12;
// מספר טלפון: ספרות, רווחים, מקפים וסוגריים, עם + בהתחלה אם צריך
const PHONE_RE = /^\+?[\d\s()-]{2,24}$/;
const TEXT_LABELS = { place: 'המקום', emoji: 'האימוג׳י', kicker: 'הכותרת', note: 'ההערה' };
const TIME_KEYS = ['arrive', 'depart', 'boardBy'];
const TIME_LABELS = { arrive: 'שעת ההגעה', depart: 'שעת ההפלגה', boardBy: 'שעת החזרה לספינה' };
// שדות של יום שיש להם מקום במסך. כל שאר השדות של יום קיים נשמרים כמו שהם
const DAY_TEXT_KEYS = ['place', 'emoji', 'kicker', 'note'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TZ_RE = /^([+-])(\d{2}):(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
// בהערה אפשר לרדת שורה
const cleanNote = (value) => String(value ?? '').replace(/\r\n/g, '\n').split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).join('\n')
  .replace(/\n{3,}/g, '\n\n').trim();

const validDate = (date) => DATE_RE.test(date) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
const validTz = (tz) => {
  const m = TZ_RE.exec(tz);
  if (!m) return false;
  const minutes = Number(m[2]) * 60 + Number(m[3]);
  return ['00', '30', '45'].includes(m[3]) && minutes <= (m[1] === '-' ? 12 * 60 : 14 * 60);
};

const dayLabel = (i, date) => `יום ${i + 1}${validDate(date || '') ? ` (${date.split('-').reverse().slice(0, 2).join('.')})` : ''}`;

// id ליום חדש: day-1, day-2... בלי להתנגש ב-id שכבר יש בטיול
const nextIds = (taken) => {
  let n = 0;
  return () => {
    let id;
    do id = `day-${++n}`; while (taken.has(id));
    taken.add(id);
    return id;
  };
};

// מזהה קצר לטיול חדש (לכתובות בעתיד): flight-2028-k3x9
const makeSlug = (kind, startDate) => {
  const year = /^\d{4}/.test(startDate || '') ? startDate.slice(0, 4) : 'trip';
  return `${kind}-${year}-${crypto.randomBytes(3).readUIntBE(0, 3).toString(36).padStart(4, '0').slice(-4)}`;
};

// body: מה שנשלח. existing: הטיול כפי שהוא במסד (אובייקט רגיל), או null לטיול חדש.
// מחזיר { trip: { name, kind, ship, days }, errors: [] }
// מספרי החירום של הטיול: { lines: [{ label, number, whatsapp }], note }. שורה ריקה לגמרי מדלגים עליה
const normalizeEmergency = (input, errors) => {
  const raw = input && typeof input === 'object' ? input : {};
  const sent = Array.isArray(raw.lines) ? raw.lines : [];
  if (sent.length > MAX_EMERGENCY_LINES) errors.push(`אפשר להוסיף עד ${MAX_EMERGENCY_LINES} מספרי חירום`);
  const lines = [];
  sent.slice(0, MAX_EMERGENCY_LINES).forEach((l, i) => {
    const line = l && typeof l === 'object' ? l : {};
    const label = clean(line.label);
    const number = clean(line.number);
    if (!label && !number) return;
    const name = `מספר חירום ${i + 1}`;
    if (!label) errors.push(`${name}: יש לכתוב למה המספר (למשל משטרה)`);
    else if (label.length > LIMITS.emergencyLabel) errors.push(`${name}: התיאור יכול להכיל עד ${LIMITS.emergencyLabel} תווים`);
    if (!PHONE_RE.test(number) || !/\d{2}/.test(number.replace(/\D/g, ''))) errors.push(`${name}: מספר הטלפון לא תקין`);
    lines.push({ label, number, whatsapp: line.whatsapp === true });
  });
  const note = cleanNote(raw.note);
  if (note.length > LIMITS.emergencyNote) errors.push(`ההערה למידע החירום יכולה להכיל עד ${LIMITS.emergencyNote} תווים`);
  return { lines, note };
};

const normalizeTripInput = (body, existing = null) => {
  const errors = [];
  const input = body && typeof body === 'object' ? body : {};
  const locked = Boolean(existing?.primary);

  const name = clean(input.name);
  if (name.length < 2) errors.push('יש לכתוב שם לטיול');
  else if (name.length > LIMITS.name) errors.push(`שם הטיול יכול להכיל עד ${LIMITS.name} תווים`);

  let kind = input.kind === undefined && existing ? existing.kind : input.kind;
  if (!KINDS.includes(kind)) {
    errors.push('יש לבחור סוג טיול: הפלגה, טיסה או טיול בארץ');
    kind = 'land';
  }
  if (locked && kind !== existing.kind) errors.push('אי אפשר לשנות את סוג הטיול שמוצג עכשיו באתר');

  const ship = kind === 'cruise' ? clean(input.ship) : '';
  if (ship.length > LIMITS.ship) errors.push(`שם הספינה יכול להכיל עד ${LIMITS.ship} תווים`);

  const sent = Array.isArray(input.days) ? input.days : [];
  if (!sent.length) errors.push('יש להוסיף לפחות יום אחד לטיול');
  if (sent.length > MAX_DAYS) errors.push(`טיול יכול להיות עד ${MAX_DAYS} ימים`);

  const oldDays = new Map((existing?.days || []).map((d) => [d.id, d]));
  const usedIds = new Set();
  const newId = nextIds(new Set(oldDays.keys()));

  const days = sent.slice(0, MAX_DAYS).map((raw, i) => {
    const d = raw && typeof raw === 'object' ? raw : {};
    const label = dayLabel(i, d.date);
    const old = typeof d.id === 'string' && oldDays.has(d.id) ? oldDays.get(d.id) : null;
    if (old && usedIds.has(old.id)) errors.push(`${label}: היום מופיע פעמיים`);
    const id = old && !usedIds.has(old.id) ? old.id : newId();
    usedIds.add(id);

    // בטיול שמוצג באתר התאריך, אזור הזמן ויום העלייה או היום בים נשארים כמו שהם
    const date = locked && old ? old.date : String(d.date ?? '');
    const tz = locked && old ? old.tz : String(d.tz ?? '');
    if (!validDate(date)) errors.push(`${label}: התאריך לא תקין`);
    if (!validTz(tz)) errors.push(`${label}: אזור הזמן לא תקין`);

    const day = { ...(old || {}), id, date, tz };
    for (const key of DAY_TEXT_KEYS) {
      const value = key === 'note' ? cleanNote(d[key]) : clean(d[key]);
      if (value.length > LIMITS[key]) errors.push(`${label}: ${TEXT_LABELS[key]} יכול להכיל עד ${LIMITS[key]} תווים`);
      if (value) day[key] = value;
      else delete day[key];
    }

    // המקום לתחזית: קו רוחב ואורך מהחיפוש באתר, והשם שנמצא. בקשה בלי השדות (מסך ישן) משאירה את מה שנשמר
    if (d.lat !== undefined || d.lon !== undefined) {
      const lat = Number(d.lat);
      const lon = Number(d.lon);
      const place = clean(d.weatherPlace).slice(0, LIMITS.weatherPlace);
      if (d.lat === null || d.lon === null || d.lat === '' || d.lon === '') {
        delete day.lat;
        delete day.lon;
        delete day.weatherPlace;
      } else if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        day.lat = Math.round(lat * 1e4) / 1e4;
        day.lon = Math.round(lon * 1e4) / 1e4;
        if (place) day.weatherPlace = place;
        else delete day.weatherPlace;
      } else {
        errors.push(`${label}: המקום למזג האוויר לא תקין`);
      }
    }

    // המדינה (it, gr) בשביל החגים הלאומיים בימי הטיול: מהעיר שנבחרה לתחזית. בקשה בלי השדה משאירה את מה שנשמר
    if (d.country !== undefined && d.country !== null) {
      const country = clean(d.country).toLowerCase();
      if (!country) delete day.country;
      else if (/^[a-z]{2}$/.test(country)) day.country = country;
      else errors.push(`${label}: המדינה לא תקינה`);
    }

    const embark = kind === 'cruise' && (locked && old ? Boolean(old.embark) : d.embark === true);
    const sea = kind === 'cruise' && !embark && (locked && old ? Boolean(old.sea) : d.sea === true);
    if (embark) day.embark = true; else delete day.embark;
    if (sea) day.sea = true; else delete day.sea;

    for (const key of TIME_KEYS) {
      const value = clean(d[key]);
      if (value && !TIME_RE.test(value)) errors.push(`${label}: ${TIME_LABELS[key]} לא תקינה`);
      if (value) day[key] = value;
      else delete day[key];
    }
    return day;
  });

  if (kind === 'cruise') {
    const embarkAt = days.findIndex((d) => d.embark);
    if (days.length && embarkAt < 0) errors.push('בהפלגה צריך לסמן את יום העלייה לספינה');
    if (days.filter((d) => d.embark).length > 1) errors.push('בהפלגה יש רק יום עלייה אחד לספינה');
    days.forEach((d, i) => {
      // שעות יש רק ביום העלייה ובימי הנמל (מיום העלייה והלאה, חוץ מימים בים)
      if (d.sea || embarkAt < 0 || i < embarkAt) for (const key of TIME_KEYS) delete d[key];
      if (d.sea && embarkAt >= 0 && i < embarkAt) errors.push(`${dayLabel(i, d.date)}: יום בים צריך להיות אחרי יום העלייה לספינה`);
      if (d.embark) delete d.arrive;
      const label = dayLabel(i, d.date);
      if (d.boardBy && !d.depart) errors.push(`${label}: כשיש שעת חזרה לספינה צריך גם שעת הפלגה`);
      else if (d.boardBy && d.boardBy >= d.depart) errors.push(`${label}: שעת החזרה לספינה צריכה להיות לפני שעת ההפלגה`);
      if (d.arrive && d.depart && d.arrive >= d.depart) errors.push(`${label}: שעת ההגעה צריכה להיות לפני שעת ההפלגה`);
      if (d.arrive && d.boardBy && d.arrive >= d.boardBy) errors.push(`${label}: שעת ההגעה צריכה להיות לפני שעת החזרה לספינה`);
    });
  } else {
    // בטיסה ובטיול בארץ אין שעות נמל
    for (const d of days) for (const key of TIME_KEYS) delete d[key];
  }

  days.forEach((d, i) => {
    if (i && validDate(d.date) && validDate(days[i - 1].date) && Date.parse(d.date) - Date.parse(days[i - 1].date) !== DAY_MS) {
      errors.push(`${dayLabel(i, d.date)}: הימים צריכים להיות רצופים, יום אחרי יום`);
    }
  });

  if (existing) {
    // בטיול שמוצג באתר הימים נשארים אותם ימים ובאותו סדר
    const oldIds = (existing.days || []).map((d) => d.id);
    if (locked && JSON.stringify(days.map((d) => d.id)) !== JSON.stringify(oldIds)) {
      errors.push('בטיול שמוצג עכשיו באתר אי אפשר להוסיף, למחוק או להזיז ימים');
    }
    // יום שיש בו אירוע או משימה קבועים (למשל העלייה לספינה) לא נמחק
    const kept = new Set(days.map((d) => d.id));
    for (const item of [...(existing.systemEvents || []), ...(existing.systemTasks || [])]) {
      if (!kept.has(item.day)) {
        const old = oldDays.get(item.day);
        errors.push(`אי אפשר למחוק את היום ${old?.place || item.day}: יש בו "${item.title}"`);
      }
    }
  }

  // בלי emergency בבקשה (למשל מסך ישן) מה שכבר שמור נשאר כמו שהוא
  const emergency = input.emergency === undefined && existing
    ? { lines: existing.emergency?.lines || [], note: existing.emergency?.note || '' }
    : normalizeEmergency(input.emergency, errors);

  // החלקים שכבויים בטיול. בלי off בבקשה מה שכבר שמור נשאר. מפתח לא מוכר פשוט לא נשמר
  const off = input.off === undefined && existing
    ? [...(existing.off || [])]
    : [...new Set((Array.isArray(input.off) ? input.off : []).filter((k) => SECTION_KEYS.has(k)))];
  if (off.length >= SECTION_KEYS.size) errors.push('צריך להשאיר לפחות חלק אחד באתר');

  const trip = { name, kind, ship, days, emergency, off };
  if (!errors.length) {
    // בדיקה אחרונה, אותה בדיקה שהשרת עושה לפני שהוא עובד עם טיול (utils/currentTrip.js)
    const finalErrors = validateTrip({ ...trip, systemEvents: existing?.systemEvents, systemTasks: existing?.systemTasks });
    errors.push(...finalErrors);
  }
  return { trip, errors: [...new Set(errors)] };
};

module.exports = { normalizeTripInput, makeSlug, KINDS, KIND_LABELS, LIMITS, MAX_DAYS, MAX_EMERGENCY_LINES };
