const express = require('express');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const EventComment = require('../models/EventComment');
const auth = require('../middleware/auth');
const { familyLabels, familyLabel } = require('../utils/families');
const { tripUsers, withTripFamilies } = require('../utils/members');
const trip = require('../utils/trip');
const { formatDate } = trip;
const { notify } = require('../utils/push');
const { commentRecipients, commentPreview } = require('../utils/commentRecipients');
const router = express.Router();

const TYPES = ['all', 'family', 'personal', 'custom'];
const CATEGORIES = ['general', 'dining', 'show', 'activity'];
const MAX_CONFIRMATION = 60;
const RSVP = ['yes', 'maybe', 'no'];
const MAX_TITLE = 120;
const MAX_TEXT = 3000;
const MAX_LOCATION = 200;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const NAME_FIELDS = 'firstName lastName family';
const NOT_FOUND = { message: 'האירוע לא נמצא' };
// "יוצר" האירועים הקבועים של הטיול
const SYSTEM_AUTHOR = { id: null, name: 'לו״ז הטיול', family: null };

const isId = (id) => mongoose.Types.ObjectId.isValid(id);
const fullName = (u) => (u ? `${u.firstName} ${u.lastName}` : 'משתמש שנמחק');
const person = (u) => ({ id: String(u._id), name: fullName(u), family: u.family || null });
// "17.08 · 19:30" לגוף ההתראה
const whenText = (ev) => [ev.date.split('-').reverse().slice(0, 2).join('.'), ev.allDay ? 'כל היום' : ev.time].filter(Boolean).join(' · ');
const sameId = (a, b) => Boolean(a) && Boolean(b) && String(a._id || a) === String(b._id || b);
// רשימת מזהים ייחודיים ותקינים מתוך קלט מהדפדפן (שאולי אינו מערך בכלל)
const idList = (value) => [...new Set((Array.isArray(value) ? value : []).map(String))].filter(isId);

router.use(auth);

// טוען את המשתמש המחובר לכל בקשה
router.use((req, res, next) => {
  const me = req.user;
  req.me = me;
  req.myFamily = me.family || null;
  next();
});

// מי רשאי לראות את האירוע (ומי מוזמן אליו)
const canSee = (event, me, myFamily) => {
  if (event.type === 'all') return true;
  if (sameId(event.createdBy, me._id)) return true;
  if (event.type === 'family') return Boolean(myFamily) && event.family === myFamily;
  if (event.type === 'custom') return event.invitees.some((i) => sameId(i, me._id));
  return false;
};

// רשימת המוזמנים המלאה לפי סוג האירוע
const audienceOf = async (event) => {
  if (event.type === 'personal') return event.createdBy ? [event.createdBy] : [];
  if (event.type === 'custom') {
    const ids = [event.createdBy?._id, ...event.invitees.map((i) => i._id || i)].filter(Boolean);
    return tripUsers({ _id: { $in: ids } }, { select: NAME_FIELDS });
  }
  const users = await tripUsers({}, { select: NAME_FIELDS });
  return event.type === 'family' ? users.filter((u) => u.family === event.family) : users;
};

const summary = (event, me) => {
  const counts = { yes: 0, maybe: 0, no: 0 };
  let myRsvp = null;
  for (const r of event.rsvps) {
    counts[r.status] += 1;
    if (sameId(r.user, me._id)) myRsvp = r.status;
  }
  return {
    id: String(event._id),
    title: event.title,
    date: event.date,
    allDay: Boolean(event.allDay),
    time: event.time || '',
    endTime: event.endTime || '',
    location: event.location || '',
    type: event.type,
    category: event.category || 'general',
    family: event.family,
    familyLabel: familyLabel(event.family),
    isSystem: Boolean(event.systemKey),
    // הטיסה של המשפחה (אירוע קבוע מהמסד, utils/tripData.js). דף הבית מציג לה טיימר
    isFlight: String(event.systemKey || '').startsWith('flight-'),
    createdBy: event.createdBy ? person(event.createdBy) : SYSTEM_AUTHOR,
    isMine: sameId(event.createdBy, me._id),
    myRsvp,
    counts,
  };
};

// בתוך כל יום: אירועים של יום שלם קודם, ואחריהם לפי שעה
const byDateTime = (a, b) =>
  a.date.localeCompare(b.date) ||
  Number(b.allDay) - Number(a.allDay) ||
  (a.time || '').localeCompare(b.time || '') ||
  new Date(a.createdAt) - new Date(b.createdAt);

// ===== בדיקת התנגשויות בלו"ז =====
// אירוע בלי שעת סיום נחשב כשעה אחת; אירוע של יום שלם תופס את כל היום
const DEFAULT_MINUTES = 60;
const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const spanOf = (ev) => {
  if (ev.allDay) return [0, 24 * 60];
  const start = toMinutes(ev.time);
  return [start, ev.endTime ? toMinutes(ev.endTime) : start + DEFAULT_MINUTES];
};
const overlaps = (a, b) => a[0] < b[1] && b[0] < a[1];
const whenLabel = (ev) => (ev.allDay ? 'יום שלם' : ev.endTime ? `${ev.time}–${ev.endTime}` : ev.time);

// האירועים של יום מסוים, בלי האירוע שעורכים עכשיו (שלא יתנגש בעצמו)
const eventsOn = (date, exceptId, extra = {}) =>
  Event.find({ date, ...extra, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).lean();

// מחזיר את המשתמשים שיש להם כבר אירוע בלו"ז שחופף לזמן המבוקש.
// אירועים שהמשתמש סימן בהם "לא מגיע" לא נחשבים. שם האירוע לא נחשף (הוא עשוי להיות אישי)
const busyInvitees = async (users, slot, exceptId) => {
  if (!users.length) return [];
  const wanted = spanOf(slot);
  const overlapping = (await eventsOn(slot.date, exceptId)).filter((ev) => overlaps(spanOf(ev), wanted));
  return users
    .map((u) => {
      const family = u.family || null;
      const clashes = overlapping.filter(
        (ev) => canSee(ev, u, family) && !ev.rsvps.some((r) => sameId(r.user, u._id) && r.status === 'no'),
      );
      return clashes.length ? { ...person(u), times: clashes.map(whenLabel) } : null;
    })
    .filter(Boolean);
};

// אירוע לכולם או משפחתי "מזמין" קבוצה שלמה, אז בודקים אותו מול האירועים המשותפים הקיימים:
// אירוע לכולם מתנגש בכל אירוע לכולם ובכל אירוע משפחתי; אירוע משפחתי מתנגש באירוע לכולם
// ובאירוע של אותה משפחה. אירועים אישיים של אחרים לא חוסמים אירועים קבוצתיים
const sharedConflicts = async (slot, type, family, myFamily, exceptId) => {
  const wanted = spanOf(slot);
  const existing = await eventsOn(slot.date, exceptId, { type: { $in: ['all', 'family'] } });
  return existing
    .filter((ev) => overlaps(spanOf(ev), wanted) && (ev.type === 'all' || type === 'all' || ev.family === family))
    .map((ev) => ({
      id: String(ev._id),
      group: ev.type === 'all' ? 'אירוע לכולם' : familyLabel(ev.family) || 'אירוע משפחתי',
      // את שם האירוע מציגים רק אם המשתמש מוזמן אליו בעצמו
      title: ev.type === 'all' || ev.family === myFamily ? ev.title : null,
      when: whenLabel(ev),
    }));
};

const busyMessage = (busy) =>
  `לא ניתן לבצע את ההזמנה: ל${busy.map((b) => b.name).join(', ל')} כבר יש אירוע בלו״ז בזמן הזה`;

// בדיקת זמינות לפני הזמנה (הטופס קורא לזה כשמסמנים מוזמן).
// בעריכת אירוע נשלח גם exceptId, כדי שהאירוע עצמו לא ייחשב התנגשות
router.post('/availability', async (req, res) => {
  const { date, allDay, time, endTime } = req.body;
  if (!DATE_RE.test(date || '') || (!allDay && !TIME_RE.test(time || ''))) {
    return res.status(400).json({ message: 'יש לבחור תאריך ושעה לפני בחירת מוזמנים' });
  }
  const slot = {
    date,
    allDay: Boolean(allDay),
    time: allDay ? '' : time,
    endTime: allDay || !TIME_RE.test(endTime || '') ? '' : endTime,
  };
  const users = await tripUsers({ _id: { $in: idList(req.body.userIds) } }, { select: NAME_FIELDS });
  const exceptId = isId(req.body.exceptId) ? req.body.exceptId : null;
  res.json({ busy: await busyInvitees(users, slot, exceptId) });
});

// בני משפחה ומשתמשים (לבחירת מוזמנים), וטווח התאריכים המותר
router.get('/people', async (req, res) => {
  const users = await tripUsers({}, { select: NAME_FIELDS, sort: { firstName: 1 } });
  res.json({ range: trip.TRIP_RANGE, me: person(req.me), families: familyLabels(), people: users.map(person) });
});

// כל האירועים שהמשתמש המחובר מוזמן אליהם
router.get('/', async (req, res) => {
  const or = [{ type: 'all' }, { createdBy: req.me._id }, { type: 'custom', invitees: req.me._id }];
  if (req.myFamily) or.push({ type: 'family', family: req.myFamily });

  const events = await Event.find({ $or: or }).populate('createdBy', NAME_FIELDS).lean();
  // המשפחה של מי שיצר כל אירוע, בטיול הזה
  const creators = await withTripFamilies(events.map((e) => e.createdBy));
  events.forEach((e, i) => { e.createdBy = creators[i]; });
  events.sort(byDateTime);
  res.json({ events: events.map((e) => summary(e, req.me)), myFamily: req.myFamily, range: trip.TRIP_RANGE });
});

// בדיקת השדות של אירוע חדש. מחזיר הודעת שגיאה, או null אם הכול תקין
const validateEvent = ({ title, description, location, date, allDay, time, endTime, type, category, confirmation }, myFamily) => {
  if (!title) return 'יש לתת לאירוע שם';
  if (title.length > MAX_TITLE) return `שם האירוע יכול להכיל עד ${MAX_TITLE} תווים`;
  if (description.length > MAX_TEXT) return 'התיאור ארוך מדי';
  if (location.length > MAX_LOCATION) return 'המיקום ארוך מדי';
  if (!DATE_RE.test(date)) return 'יש לבחור תאריך';
  if (date < trip.TRIP_RANGE.min || date > trip.TRIP_RANGE.max) return `אפשר להוסיף אירועים רק בין ${formatDate(trip.TRIP_RANGE.min)} ל-${formatDate(trip.TRIP_RANGE.max)}`;
  if (!allDay && !TIME_RE.test(time)) return 'יש לבחור שעה, או לסמן אירוע של יום שלם';
  if (endTime && (!TIME_RE.test(endTime) || endTime <= time)) return 'שעת הסיום צריכה להיות אחרי שעת ההתחלה';
  if (!TYPES.includes(type)) return 'סוג האירוע אינו תקין';
  if (!CATEGORIES.includes(category)) return 'סוג ההזמנה אינו תקין';
  if (confirmation.length > MAX_CONFIRMATION) return 'מספר האישור ארוך מדי';
  if (type === 'family' && !myFamily) return 'שם המשפחה שלך לא משויך למשפחה, אז אי אפשר ליצור אירוע משפחתי';
  return null;
};

// קורא את שדות האירוע מהבקשה ובודק אותם ואת ההתנגשויות בלו"ז, גם ביצירה וגם בעריכה.
// אם משהו לא תקין עונה בעצמו ומחזיר null; אחרת מחזיר את השדות לשמירה
const prepareEvent = async (req, res, exceptId = null) => {
  const allDay = Boolean(req.body.allDay);
  const fields = {
    title: String(req.body.title || '').trim(),
    description: String(req.body.description || '').trim(),
    location: String(req.body.location || '').trim(),
    date: String(req.body.date || ''),
    allDay,
    time: allDay ? '' : String(req.body.time || ''),
    endTime: allDay ? '' : String(req.body.endTime || ''),
    type: req.body.type,
    category: req.body.category || 'general',
    confirmation: String(req.body.confirmation || '').trim(),
  };
  const invalid = validateEvent(fields, req.myFamily);
  if (invalid) {
    res.status(400).json({ message: invalid });
    return null;
  }

  const { type } = fields;
  fields.family = type === 'family' ? req.myFamily : null;
  if (type === 'all' || type === 'family') {
    const clashes = await sharedConflicts(fields, type, fields.family, req.myFamily, exceptId);
    if (clashes.length) {
      res.status(409).json({
        code: 'SHARED_CONFLICT',
        message: 'לא ניתן לבצע את ההזמנה: בזמן הזה כבר קיים אירוע שכולל את המוזמנים',
        clashes,
      });
      return null;
    }
  }

  fields.invitees = [];
  if (type === 'custom') {
    const ids = idList(req.body.invitees).filter((id) => !sameId(id, req.me._id));
    if (!ids.length) {
      res.status(400).json({ message: 'יש לבחור לפחות מוזמן אחד' });
      return null;
    }
    // רק חברי הטיול הנוכחי
    const users = await tripUsers({ _id: { $in: ids } }, { select: NAME_FIELDS });
    if (users.length !== ids.length) {
      res.status(400).json({ message: 'חלק מהמוזמנים לא נמצאו' });
      return null;
    }

    const busy = await busyInvitees(users, fields, exceptId);
    if (busy.length) {
      res.status(409).json({ code: 'INVITEE_BUSY', message: busyMessage(busy), busy });
      return null;
    }
    fields.invitees = ids;
  }
  return fields;
};

// יצירת אירוע
router.post('/', async (req, res) => {
  const fields = await prepareEvent(req, res);
  if (!fields) return;

  const event = await Event.create({
    ...fields,
    createdBy: req.me._id,
    // יוצר האירוע מגיע כברירת מחדל
    rsvps: [{ user: req.me._id, status: 'yes' }],
  });
  res.status(201).json({ id: String(event._id) });

  // התראה לכל המוזמנים (חוץ ממי שיצר)
  const audience = await audienceOf(event);
  notify({
    to: audience.map((u) => u._id),
    except: req.me._id,
    title: `📅 אירוע חדש: ${event.title}`,
    body: `${whenText(event)} · הוסיף/ה: ${fullName(req.me)}`,
    url: `/schedule/${event._id}`,
  });
});

// טוען אירוע ומוודא שהמשתמש מוזמן אליו. אם לא, עונה 404 ומחזיר null
const loadEvent = async (req, res) => {
  const event = isId(req.params.id)
    ? await Event.findById(req.params.id).populate('createdBy', NAME_FIELDS).populate('invitees', NAME_FIELDS)
    : null;
  if (!event || !canSee(event, req.me, req.myFamily)) {
    res.status(404).json(NOT_FOUND);
    return null;
  }
  return event;
};

// פרטי האירוע המלאים: מוזמנים, אישורי הגעה ותגובות
router.get('/:id', async (req, res) => {
  const event = await loadEvent(req, res);
  if (!event) return;

  const [audience, loaded] = await Promise.all([
    audienceOf(event),
    EventComment.find({ event: event._id }).sort({ createdAt: 1 }).populate('author', NAME_FIELDS).lean(),
  ]);
  const authors = await withTripFamilies(loaded.map((c) => c.author));
  const comments = loaded.map((c, i) => ({ ...c, author: authors[i] }));
  const rsvpByUser = Object.fromEntries(event.rsvps.map((r) => [String(r.user), r.status]));

  res.json({
    ...summary(event, req.me),
    description: event.description,
    confirmation: event.confirmation || '',
    // לטופס העריכה (רק יוצר האירוע עורך)
    invitees: event.invitees.map((u) => String(u._id || u)),
    guests: audience.map((u) => ({ ...person(u), rsvp: rsvpByUser[String(u._id)] || null })),
    comments: comments.map((c) => ({
      id: String(c._id),
      parent: c.parent ? String(c.parent) : null,
      text: c.deletedAt ? '' : c.text,
      deleted: Boolean(c.deletedAt),
      mine: !c.deletedAt && sameId(c.author, req.me._id),
      author: person(c.author || { _id: '', firstName: 'משתמש', lastName: 'שנמחק' }),
      createdAt: c.createdAt,
    })),
  });
});

// אישור הגעה
router.put('/:id/rsvp', async (req, res) => {
  const { status } = req.body;
  if (!RSVP.includes(status)) return res.status(400).json({ message: 'אישור ההגעה אינו תקין' });
  const event = await loadEvent(req, res);
  if (!event) return;

  const existing = event.rsvps.find((r) => sameId(r.user, req.me._id));
  if (existing) {
    existing.status = status;
    existing.updatedAt = new Date();
  } else {
    event.rsvps.push({ user: req.me._id, status });
  }
  await event.save();
  res.json({ myRsvp: status });
});

// ביטול אישור הגעה (חוזר למצב "טרם אישרת")
router.delete('/:id/rsvp', async (req, res) => {
  const event = await loadEvent(req, res);
  if (!event) return;

  event.rsvps = event.rsvps.filter((r) => !sameId(r.user, req.me._id));
  await event.save();
  res.json({ myRsvp: null });
});

// תגובה או תגובה לתגובה
router.post('/:id/comments', async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ message: 'לא ניתן לשלוח תגובה ריקה' });
  if (text.length > MAX_TEXT) return res.status(400).json({ message: 'התגובה ארוכה מדי' });

  const event = await loadEvent(req, res);
  if (!event) return;

  let parent = null;
  let parentAuthor = null;
  if (req.body.parentId) {
    const found = isId(req.body.parentId)
      ? await EventComment.findOne({ _id: req.body.parentId, event: event._id }).select('author').lean()
      : null;
    if (!found) return res.status(400).json({ message: 'התגובה המקורית לא נמצאה' });
    parent = found._id;
    parentAuthor = found.author;
  }

  const comment = await EventComment.create({ event: event._id, author: req.me._id, parent, text });
  res.status(201).json({
    id: String(comment._id),
    parent: parent ? String(parent) : null,
    text: comment.text,
    deleted: false,
    mine: true,
    author: person(req.me),
    createdAt: comment.createdAt,
  });

  // התראה על התגובה (utils/commentRecipients.js)
  const [audience, commenters] = await Promise.all([
    event.type === 'all' ? [] : audienceOf(event),
    EventComment.distinct('author', { event: event._id }),
  ]);
  const to = commentRecipients({
    type: event.type,
    createdBy: event.createdBy?._id || null,
    audience: audience.map((u) => u._id),
    rsvps: event.rsvps,
    commenters,
    parentAuthor,
    author: req.me._id,
  });
  if (to.length) {
    notify({
      to,
      title: `💬 ${parent ? 'תגובה לתגובה' : 'תגובה חדשה'}: ${event.title}`,
      body: commentPreview(req.me.firstName, text),
      url: `/schedule/${event._id}`,
    });
  }
});

// מחיקת תגובה (רק מי שכתב אותה). תגובה שיש לה תגובות נשארת במקומה בלי הטקסט, כדי שהתשובות לא ייעלמו
router.delete('/:id/comments/:commentId', async (req, res) => {
  const event = await loadEvent(req, res);
  if (!event) return;
  const comment = isId(req.params.commentId)
    ? await EventComment.findOne({ _id: req.params.commentId, event: event._id, deletedAt: { $exists: false } })
    : null;
  if (!comment) return res.status(404).json({ message: 'התגובה לא נמצאה' });
  if (!sameId(comment.author, req.me._id)) return res.status(403).json({ message: 'אפשר למחוק רק תגובה שכתבת' });

  const hasReplies = await EventComment.exists({ parent: comment._id });
  if (hasReplies) {
    comment.deletedAt = new Date();
    await comment.save();
  } else {
    await comment.deleteOne();
  }
  res.json({ ok: true, kept: Boolean(hasReplies) });
});

// עריכת אירוע (רק מי שיצר אותו; את האירועים הקבועים אי אפשר לערוך).
// אישורי ההגעה והתגובות נשמרים, חוץ מאישורים של מי שכבר לא מוזמן
router.put('/:id', async (req, res) => {
  const event = await loadEvent(req, res);
  if (!event) return;
  if (event.systemKey) return res.status(403).json({ message: 'זה אירוע קבוע של הטיול ואי אפשר לערוך אותו' });
  if (!sameId(event.createdBy, req.me._id)) return res.status(403).json({ message: 'רק מי שיצר את האירוע יכול לערוך אותו' });

  const fields = await prepareEvent(req, res, event._id);
  if (!fields) return;

  const before = await audienceOf(event);
  event.set(fields);
  const after = await audienceOf(event);
  const stillInvited = new Set(after.map((u) => String(u._id)));
  event.rsvps = event.rsvps.filter((r) => stillInvited.has(String(r.user)));
  await event.save();
  res.json({ id: String(event._id) });

  notify({
    to: [...stillInvited],
    except: req.me._id,
    title: `✏️ אירוע עודכן: ${event.title}`,
    body: `${whenText(event)} · עדכן/ה: ${fullName(req.me)}`,
    url: `/schedule/${event._id}`,
  });
  const removed = before.filter((u) => !stillInvited.has(String(u._id)));
  if (removed.length) {
    notify({
      to: removed.map((u) => u._id),
      except: req.me._id,
      title: `❌ אירוע בוטל: ${event.title}`,
      body: `כבר לא מוזמנים אליו · עדכן/ה: ${fullName(req.me)}`,
      url: '/schedule',
    });
  }
});

// מחיקת אירוע (רק מי שיצר אותו; את האירועים הקבועים אי אפשר למחוק)
router.delete('/:id', async (req, res) => {
  const event = await loadEvent(req, res);
  if (!event) return;
  if (event.systemKey) return res.status(403).json({ message: 'זה אירוע קבוע של הטיול ואי אפשר למחוק אותו' });
  if (!sameId(event.createdBy, req.me._id)) return res.status(403).json({ message: 'רק מי שיצר את האירוע יכול למחוק אותו' });

  const audience = await audienceOf(event);
  await Promise.all([EventComment.deleteMany({ event: event._id }), event.deleteOne()]);
  res.json({ ok: true });
  notify({
    to: audience.map((u) => u._id),
    except: req.me._id,
    title: `❌ אירוע בוטל: ${event.title}`,
    body: `${whenText(event)} · ביטל/ה: ${fullName(req.me)}`,
    url: '/schedule',
  });
});

// יוצר (או מעדכן) את האירועים הקבועים של הטיול שבקוד (תחילת ההפלגה). הטיסות של המשפחות נשמרות במסד.
// אישורי ההגעה והתגובות עליהם נשמרים בין הפעלות של השרת
const seedSystemEvents = () =>
  Event.bulkWrite(
    trip.SYSTEM_EVENTS.map(({ systemKey, ...fields }) => ({
      updateOne: {
        filter: { systemKey },
        update: {
          $set: { ...fields, allDay: false },
          $setOnInsert: { systemKey, createdBy: null, invitees: [], rsvps: [] },
        },
        upsert: true,
      },
    })),
  );

module.exports = router;
module.exports.seedSystemEvents = seedSystemEvents;
