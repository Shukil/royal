const express = require('express');
const Trip = require('../models/Trip');
const TripMember = require('../models/TripMember');
const Poll = require('../models/Poll');
const Task = require('../models/Task');
const auth = require('../middleware/auth');
const { joinTripLimits } = require('../middleware/rateLimits');
const { isTripAdmin, familyForNewUser } = require('../utils/families');
const { cabinFor } = require('../utils/cabins');
const {
  tripSummary, inviteTarget, addMember, newInviteCode, inviteCodeOf, fileMode,
} = require('../utils/members');
const currentTrip = require('../utils/currentTrip');
const { runInTrip } = require('../utils/tripContext');
const router = express.Router();

// "הטיולים שלי": כל הטיולים שהמשתמש חבר בהם, הצטרפות לטיול נוסף עם קוד הזמנה,
// והחלפת קוד ההזמנה של טיול (למנהלי הטיול). מי חבר באיזה טיול: models/TripMember.js
router.use(auth);

const NO_TRIPS = { message: 'אפשר להצטרף לטיולים נוספים רק אחרי שהטיול נשמר במסד' };

// כל הטיולים שלי, מהקרוב לרחוק, והטיולים שהסתיימו בסוף (הארכיון)
// מה מחכה לי בטיול (לשורה של הטיול ב"הטיולים שלי"): סקרים פתוחים שעוד לא הצבעתי בהם ושאני רואה
// (לכולם, או למשפחה שלי בטיול הזה), ומשימות פתוחות שמוטלות עליי. השאילתות על טיול אחר מהטיול של הבקשה,
// ולכן עם allTrips וסינון מפורש לטיול (utils/tripScope.js)
const waitingIn = async (trip, member, userId) => {
  const audience = member?.family ? [{ audience: 'all' }, { audience: 'family', family: member.family }] : [{ audience: 'all' }];
  const [polls, tasks] = await Promise.all([
    Poll.countDocuments({ trip: trip._id, closedAt: null, 'votes.user': { $ne: userId }, $or: audience }).setOptions({ allTrips: true }),
    Task.countDocuments({ trip: trip._id, done: false, assignee: userId }).setOptions({ allTrips: true }),
  ]);
  return { polls, tasks };
};

router.get('/', async (req, res) => {
  if (fileMode()) return res.json({ trips: [], current: null });
  const userId = (req.account || req.user)._id;
  const list = await Promise.all((req.trips || []).map(async ({ trip, member }) => {
    const summary = tripSummary(trip, member, req.account);
    return {
      ...summary,
      // קוד ההזמנה מוצג רק למי שמנהל את הטיול
      inviteCode: member?.role === 'admin' || isTripAdmin(req.account) ? inviteCodeOf(trip) : null,
      // בטיול שהסתיים כבר לא מחכה כלום
      waiting: summary.archived ? null : await waitingIn(trip, member, userId),
    };
  }));
  list.sort((a, b) => Number(a.archived) - Number(b.archived)
    || (a.archived ? String(b.start).localeCompare(String(a.start)) : String(a.start).localeCompare(String(b.start))));
  res.json({ trips: list, current: req.trip?._id ? String(req.trip._id) : null });
});

// הצטרפות לטיול נוסף עם קוד ההזמנה שלו. מי שכבר חבר בטיול מקבל אותו בחזרה בלי שינוי
router.post('/join', joinTripLimits, async (req, res) => {
  if (fileMode()) return res.status(400).json(NO_TRIPS);
  const target = await inviteTarget(req.body?.code);
  const trip = target?.trip;
  if (!trip?._id) return res.status(404).json({ message: 'קוד ההזמנה לא נמצא. כדאי לבדוק אותו מול מי ששלח אותו.' });

  // משפחה וחדר: קישור של משפחה מכניס ישר למשפחה. אחרת ניחוש ראשוני לפי השם, מהמשפחות והחדרים של הטיול (כמו בהרשמה)
  const account = req.account || req.user;
  const fields = await runInTrip(trip, async () => ({
    cabinNumber: await cabinFor(account.firstName),
    family: target.family || await familyForNewUser(account.lastName),
  }));
  const { member, added } = await addMember(account._id, trip._id, fields);
  // חבר שכבר היה בטיול בלי משפחה, ונכנס עכשיו מקישור של משפחה: מצטרף אליה
  if (!added && target.family && !member.family) {
    await TripMember.updateOne({ _id: member._id }, { $set: { family: target.family } });
  }
  res.status(added ? 201 : 200).json({
    trip: tripSummary(trip, null, account),
    added,
    family: target.familyLabel || null,
  });
});

// קוד הזמנה חדש לטיול הנוכחי (למשל אם הקוד הגיע למי שלא צריך). הקוד הקודם מפסיק לעבוד.
// הקוד הישן של ההפלגה (INVITE_CODE ב-Render) נשאר בשליטת מי שמנהל את השרת
router.post('/invite', async (req, res) => {
  if (fileMode()) return res.status(400).json(NO_TRIPS);
  if (!isTripAdmin(req.user)) return res.status(403).json({ message: 'רק מנהלי הטיול יכולים להחליף את קוד ההזמנה' });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = newInviteCode();
    try {
      await Trip.updateOne({ _id: req.trip._id }, { $set: { inviteCode: code } });
      currentTrip.forget(req.trip._id);
      if (currentTrip.isPrimary(req.trip._id)) await currentTrip.load();
      return res.json({ inviteCode: code });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  return res.status(500).json({ message: 'לא הצלחנו ליצור קוד חדש. אפשר לנסות שוב.' });
});

module.exports = router;
