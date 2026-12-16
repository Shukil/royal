const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Trip = require('../models/Trip');
const TripMember = require('../models/TripMember');
const auth = require('../middleware/auth');
const { signToken } = require('../middleware/auth');
const { loginLimits, forgotPasswordLimits, verifyEmailLimits, registerLimits, changePasswordLimits } = require('../middleware/rateLimits');
const { sendResetEmail, sendVerifyEmail } = require('../utils/mailer');
const { cabinFor, cabinTypes, UNASSIGNED } = require('../utils/cabins');
const { familyLabel, familyForNewUser, isAdminUser, isSiteAdmin, isTripAdmin } = require('../utils/families');
const {
  tripUsers, inviteTarget, inviteCodeOf, tripSummary, resolveTrip, overlay, fileMode,
} = require('../utils/members');
const { runInTrip } = require('../utils/tripContext');
const router = express.Router();

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8; // רק לסיסמה חדשה; מי שכבר נרשם עם סיסמה קצרה יותר ממשיך להתחבר איתה
const RESET_TTL = 60 * 60 * 1000; // שעה
const VERIFY_TTL = 7 * 24 * 60 * 60 * 1000; // שבוע
const BCRYPT_ROUNDS = 10;
// hash מזויף להשוואה כשאין משתמש עם המייל: כך התחברות עם מייל שלא קיים לוקחת אותו זמן כמו עם סיסמה שגויה,
// ואי אפשר לגלות לפי מהירות התשובה אילו מיילים רשומים
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);
const BAD_LOGIN = 'המייל או הסיסמה שגויים';
// עד 128 תווים: bcrypt מתעלם ממה שאחרי 72 בתים, ואין סיבה לקבל קלט ענק
const MAX_PASSWORD = 128;
const SHORT_PASSWORD = `הסיסמה צריכה להכיל לפחות ${MIN_PASSWORD} תווים (ועד ${MAX_PASSWORD})`;

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const isValidPassword = (password) =>
  typeof password === 'string' && password.length >= MIN_PASSWORD && password.length <= MAX_PASSWORD;

// יוצר טוקן אקראי: הגרסה הגלויה נשלחת במייל, ורק ה-hash נשמר במסד
const createToken = () => {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
};

// אימות המייל: שדות למשתמש חדש (או לשליחה חוזרת), והקישור שנשלח במייל. ה-hash בלבד נשמר במסד
const newVerification = () => {
  const { token, hash } = createToken();
  return { token, fields: { emailVerified: false, verifyTokenHash: hash, verifyTokenExpires: new Date(Date.now() + VERIFY_TTL) } };
};

// מייל שלא נשלח (תקלה ב-SMTP) לא מכשיל את ההרשמה: אפשר לבקש מייל חדש מהפרופיל
const sendVerification = async (user, token) => {
  try {
    await sendVerifyEmail(user.email, user.firstName, `${CLIENT_URL}/verify-email?token=${token}`);
    return true;
  } catch (err) {
    console.error('Sending the verification email failed', err.message);
    return false;
  }
};

// קוד ההזמנה להרשמה: לכל טיול קוד משלו (מנהל הטיול מעביר אותו הלאה, routes/trips.js), והקוד הישן
// של ההפלגה (INVITE_CODE ב-Render) ממשיך לעבוד להפלגה. ההשוואה לא תלויה ברישיות וברווחים (utils/members.js)
const registrationOpen = async () =>
  Boolean(process.env.INVITE_CODE) || (!fileMode() && Boolean(await Trip.exists({ inviteCode: { $type: 'string' } })));

// כל החדרים ומי גר בכל אחד (שמות פרטיים), לפי מה שנשמר במסד.
// מחזיר גם את רשימת המשתמשים עצמה, כדי לדעת מי השותפים לחדר של משתמש מסוים לפי המזהה שלו
// ולא לפי השם הפרטי (שני שותפים יכולים לשאת את אותו שם פרטי)
const cabinRoster = async () => {
  const users = await tripUsers({ cabinNumber: { $nin: [null, '', UNASSIGNED] } }, { select: 'firstName cabinNumber', sort: { firstName: 1 } });
  const byCabin = {};
  for (const u of users) (byCabin[u.cabinNumber] ||= []).push(u.firstName);
  return { byCabin, users };
};

// פרטי המשתמש שהאתר שומר, בטיול הנוכחי. החדר, השותפים לחדר, המשפחה וההרשאות נקבעים כאן בלבד
// (ומשתנים בדף ניהול המשפחות, routes/admin.js). user: המשתמש עם הפרטים שלו בטיול (middleware/auth.js).
// trips: כל הטיולים שלו ([{ member, trip }]), ו-trip הטיול שמוצג עכשיו
const userPayload = async (user, { trip = null, trips = [] } = {}) => {
  const [{ byCabin: cabins, users: roster }, types] = await Promise.all([cabinRoster(), cabinTypes()]);
  return {
    id: user._id,
    name: `${user.firstName} ${user.lastName}`,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    // false רק למי שנרשם ועוד לא אישר את הקישור מהמייל (משתמשים ותיקים נחשבים מאומתים)
    emailVerified: user.emailVerified !== false,
    cabinNumber: user.cabinNumber,
    cabinGuests: cabins[user.cabinNumber] || [],
    // השותפים לחדר, בלי המשתמש עצמו. אם אף שותף עוד לא נרשם לאתר, הרשימה ריקה
    cabinMates: roster
      .filter((u) => u.cabinNumber === user.cabinNumber && String(u._id) !== String(user._id))
      .map((u) => u.firstName),
    // כל החדרים, כדי שטבלת החדרים תעבוד גם בלי אינטרנט
    cabins,
    // סוג כל חדר של הקבוצה ({ מספר: interior / balcony }), מהמסד. האתר מציג לפיו את פרטי החדר
    cabinTypes: types,
    family: user.family || null,
    familyLabel: familyLabel(user.family),
    isAdmin: isAdminUser(user),
    // מנהל אתר (ADMIN_EMAILS): רק לו מוצגים דפים כמו ניהול הטיולים. השרת חוסם אותם גם בעצמו
    isSiteAdmin: isSiteAdmin(user),
    // מנהל הטיול הנוכחי: מזמין אנשים ומחליף את קוד ההזמנה (דף "הטיולים שלי")
    isTripAdmin: isTripAdmin(user),
    // קוד ההרשמה של הטיול מוצג רק למנהלים (מנהלי האתר, הטיול והמשפחות), כדי שרק הם יעבירו אותו הלאה
    inviteCode: isAdminUser(user) ? inviteCodeOf(trip) : null,
    // הטיול שמוצג עכשיו וכל הטיולים של המשתמש (להחלפה בתפריט). בלי טיול במסד: ריק
    tripId: trip?._id ? String(trip._id) : null,
    trips: trips.map(({ trip: t, member }) => tripSummary(t, member, user)),
  };
};

// הטיול שמוצג למשתמש שהתחבר עכשיו (ברירת המחדל), עם הפרטים שלו בו
const payloadFor = async (user, requested = '') => {
  if (fileMode()) return userPayload(user);
  const chosen = await resolveTrip(user, requested);
  const target = chosen.error ? await resolveTrip(user, '') : chosen;
  return runInTrip(target.trip, () => userPayload(overlay(user, target.member), { trip: target.trip, trips: target.list }));
};

// הרשמת נוסע חדש, לטיול של קוד ההזמנה
router.post('/register', registerLimits, async (req, res) => {
  const firstName = String(req.body.firstName || '').trim();
  const lastName = String(req.body.lastName || '').trim();
  const email = normalizeEmail(req.body.email);
  const { password } = req.body;

  if (!(await registrationOpen())) return res.status(403).json({ message: 'ההרשמה סגורה כרגע. כדאי לפנות למארגני הטיול.' });
  // קוד של טיול או של משפחה (קישור ההזמנה של משפחה מכניס ישר אליה)
  const target = await inviteTarget(req.body.inviteCode);
  const trip = target?.trip;
  if (!trip) return res.status(403).json({ message: 'קוד ההזמנה שגוי. את הקוד מקבלים ממארגני הטיול.' });
  if (!firstName || !lastName) return res.status(400).json({ message: 'יש למלא שם פרטי ושם משפחה' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'כתובת המייל אינה תקינה' });
  if (!isValidPassword(password)) return res.status(400).json({ message: SHORT_PASSWORD });

  const duplicate = { message: 'כבר קיים משתמש עם כתובת המייל הזו. אפשר להתחבר ולהצטרף לטיול מהקישור.' };
  if (await User.exists({ email })) return res.status(400).json(duplicate);

  // החדר והמשפחה: ניחוש ראשוני לפי השם, מהחדרים והמשפחות של הטיול; מנהל יכול לשנות בדף ניהול המשפחות
  const guess = async () => ({ cabinNumber: await cabinFor(firstName), family: target.family || await familyForNewUser(lastName) });
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const verification = newVerification();

  // בלי טיול במסד: הפרטים נשמרים אצל המשתמש, כמו קודם
  if (!trip._id) {
    try {
      const user = await User.create({ firstName, lastName, email, password: hash, ...verification.fields, ...(await guess()) });
      const verifySent = await sendVerification(user, verification.token);
      return res.status(201).json({ message: 'נרשמת בהצלחה!', cabin: user.cabinNumber, verifySent });
    } catch (error) {
      // שתי הרשמות באותו רגע עם אותו מייל: האינדקס הייחודי תופס את השנייה
      if (error.code === 11000) return res.status(400).json(duplicate);
      throw error;
    }
  }

  // החברות בטיול נוצרת לפני המשתמש: משתמש בלי אף חברות נחשב חבר ותיק בהפלגה (utils/members.js),
  // ואסור שמי שנרשם לטיול אחר ייחשב כך אם משהו נכשל באמצע
  const userId = new mongoose.Types.ObjectId();
  const fields = await runInTrip(trip, guess);
  await TripMember.create({ trip: trip._id, user: userId, ...fields });
  try {
    // משפחה וחדר שמורים בחברות. אצל המשתמש null, כדי שההקמה בהפעלת השרת לא תשייך אותו (utils/families.js)
    await User.create({ _id: userId, firstName, lastName, email, password: hash, family: null, ...verification.fields });
  } catch (error) {
    await TripMember.deleteMany({ user: userId });
    if (error.code === 11000) return res.status(400).json(duplicate);
    throw error;
  }
  const verifySent = await sendVerification({ email, firstName }, verification.token);
  res.status(201).json({ message: 'נרשמת בהצלחה!', cabin: fields.cabinNumber, trip: trip.name, family: target.familyLabel || null, verifySent });
});

// התחברות
router.post('/login', loginLimits, async (req, res) => {
  const user = await User.findOne({ email: normalizeEmail(req.body.email) });
  const isMatch = await bcrypt.compare(String(req.body.password || ''), user ? user.password : DUMMY_HASH);
  if (!user || !isMatch) return res.status(400).json({ message: BAD_LOGIN });

  res.json({ token: signToken(user, Boolean(req.body.remember)), user: await payloadFor(user.toObject(), req.body.trip) });
});

// הפרטים העדכניים של המשתמש המחובר. האתר קורא לזה בכל טעינה, כך ששינוי בדף ניהול המשפחות
// (חדר, משפחה, מנהל) מגיע גם למי שכבר מחובר
router.get('/me', auth, async (req, res) => {
  res.json({ user: await userPayload(req.user, { trip: req.trip, trips: req.trips }) });
});

// חידוש הטוקן בזמן שמשתמשים באתר. בלי "השאר אותי מחובר": עוד 15 דקות מעכשיו.
// עם הסימון: עוד 30 יום מעכשיו (או עד אחרי הטיול, ראו middleware/auth.js). האתר מבקש את זה פעם ביום
// כשיש אינטרנט, כך שמי שמשתמש באתר לא מתנתק. טוקן שכבר פג או בוטל לא מתחדש, וצריך להתחבר מחדש
router.post('/refresh', auth, async (req, res) => {
  res.json({ token: signToken(req.user, req.remember) });
});

// התנתקות מכל המכשירים (למשל אחרי שטלפון אבד): כל הטוקנים הקיימים מפסיקים לעבוד, כולל "השאר אותי מחובר"
router.post('/logout-all', auth, async (req, res) => {
  await User.updateOne({ _id: req.userId }, { $inc: { tokenVersion: 1 } });
  res.json({ message: 'נותקת מכל המכשירים.' });
});

// החלפת סיסמה מתוך האתר. כל המכשירים האחרים מתנתקים, והמכשיר הנוכחי מקבל טוקן חדש
router.put('/password', auth, changePasswordLimits, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!isValidPassword(newPassword)) return res.status(400).json({ message: SHORT_PASSWORD });

  const user = await User.findById(req.userId);
  if (!user) return res.status(401).json({ message: 'יש להתחבר' });
  if (!(await bcrypt.compare(String(currentPassword || ''), user.password))) {
    return res.status(400).json({ message: 'הסיסמה הנוכחית שגויה' });
  }

  user.password = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.json({ message: 'הסיסמה עודכנה. שאר המכשירים שלך נותקו.', token: signToken(user, req.remember) });
});

// אימות המייל בעזרת הקישור מהמייל. עובד גם בלי להתחבר (הקישור נפתח לפעמים בטלפון אחר)
router.post('/verify-email', async (req, res) => {
  const { token } = req.body;
  const invalid = { message: 'קישור האימות אינו תקין או שפג תוקפו. אפשר לבקש קישור חדש מהפרופיל באתר.' };
  if (!token || typeof token !== 'string') return res.status(400).json(invalid);

  const user = await User.findOneAndUpdate(
    { verifyTokenHash: hashToken(token), verifyTokenExpires: { $gt: new Date() } },
    { $set: { emailVerified: true }, $unset: { verifyTokenHash: 1, verifyTokenExpires: 1 } },
  );
  if (!user) return res.status(400).json(invalid);
  res.json({ message: 'המייל אומת, תודה!' });
});

// שליחה חוזרת של מייל האימות, מהפרופיל
router.post('/resend-verification', auth, verifyEmailLimits, async (req, res) => {
  const user = await User.findById(req.userId).select('email firstName emailVerified').lean();
  if (!user) return res.status(401).json({ message: 'יש להתחבר' });
  if (user.emailVerified !== false) return res.status(400).json({ message: 'המייל שלך כבר מאומת' });

  const verification = newVerification();
  await User.updateOne({ _id: user._id }, { $set: verification.fields });
  if (!(await sendVerification(user, verification.token))) {
    return res.status(503).json({ message: 'שליחת המייל נכשלה. אפשר לנסות שוב מאוחר יותר.' });
  }
  res.json({ message: `שלחנו קישור לאימות אל ${user.email}. כדאי לבדוק גם בספאם.` });
});

// בקשה לשחזור סיסמה
router.post('/forgot-password', forgotPasswordLimits, async (req, res) => {
  const user = await User.findOne({ email: normalizeEmail(req.body.email) });

  if (user) {
    const { token, hash } = createToken();
    user.resetTokenHash = hash;
    user.resetTokenExpires = new Date(Date.now() + RESET_TTL);
    await user.save();
    await sendResetEmail(user.email, user.firstName, `${CLIENT_URL}/reset-password?token=${token}`);
  }

  // תשובה זהה בכל מקרה, כדי לא לחשוף אילו מיילים רשומים
  res.json({ message: 'אם המייל רשום במערכת, נשלח אליו קישור לאיפוס הסיסמה.' });
});

// איפוס סיסמה בעזרת הטוקן מהמייל
router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body;
  if (!token || typeof token !== 'string') return res.status(400).json({ message: 'קישור האיפוס אינו תקין' });
  if (!isValidPassword(password)) return res.status(400).json({ message: SHORT_PASSWORD });

  const user = await User.findOne({
    resetTokenHash: hashToken(token),
    resetTokenExpires: { $gt: new Date() },
  });
  if (!user) return res.status(400).json({ message: 'קישור האיפוס אינו תקין או שפג תוקפו' });

  user.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  // הקישור הגיע למייל, אז המייל שייך למי שאיפס: הוא גם מאומת
  if (user.emailVerified === false) {
    user.emailVerified = true;
    user.verifyTokenHash = undefined;
    user.verifyTokenExpires = undefined;
  }
  // מי שאיפס סיסמה כנראה חושש שמישהו אחר נכנס לחשבון: מנתקים את כל המכשירים
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  res.json({ message: 'הסיסמה עודכנה בהצלחה! אפשר להתחבר עם הסיסמה החדשה.' });
});

module.exports = router;
