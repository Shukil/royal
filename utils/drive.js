const crypto = require('node:crypto');
const AppSetting = require('../models/AppSetting');
const currentTrip = require('./currentTrip');
const trip = require('./trip');

// התמונות של יומן הזיכרונות נשמרות ב-Google Drive של מי שחיבר את היומן (מנהל אתר),
// דרך ה-API הרשמי של Google, בלי ספרייה נוספת (fetch של Node).
//
// הרשאה: drive.file בלבד. כלומר האתר רואה ומשנה רק קבצים ותיקיות שהוא עצמו יצר,
// ולא את שאר הקבצים ב-Drive.
// החיבור נעשה פעם אחת (routes/journal.js, /drive/connect): Google מחזיר refresh token,
// שנשמר במסד מוצפן במפתח שנגזר מ-JWT_SECRET. אם JWT_SECRET מוחלף, צריך לחבר מחדש.
// צריך GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET בשרת (README.md מסביר איך משיגים אותם)

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
const FOLDER = 'application/vnd.google-apps.folder';
const ROOT_NAME = 'יומן ההפלגה 2027';
const TOKEN_KEY = 'drive.token';
const FOLDERS_KEY = 'drive.folders';

const PLACES = {
  'rome-1': 'רומא', 'rome-2': 'רומא', 'rome-3': 'רומא',
  embark: 'עלייה לספינה', 'sea-1': 'יום בים', santorini: 'סנטוריני', kusadasi: 'קושאדסי',
  mykonos: 'מיקונוס', 'sea-2': 'יום בים', naples: 'נאפולי', disembark: 'ירידה מהספינה',
};
const placeOf = (date) => {
  const day = trip.dayByDate(date);
  return day ? day.place || PLACES[day.id] || '' : '';
};

// לכל טיול תיקייה ראשית משלו ב-Drive. ההפלגה (הטיול הראשי) ממשיכה עם התיקיות שכבר נוצרו לה
const tripKey = (key) => {
  const id = currentTrip.id();
  return !id || currentTrip.isPrimary(id) ? key : `${id}:${key}`;
};
const rootName = () => {
  const id = currentTrip.id();
  return !id || currentTrip.isPrimary(id) ? ROOT_NAME : `יומן ${currentTrip.get().name}`;
};

// שגיאה שהאתר מציג למשתמש: היומן לא מחובר, או ש-Google לא זמין
class DriveError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const isConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

// ===== הצפנת הטוקן במסד =====
const secretKey = () => crypto.createHash('sha256').update(`drive-token:${process.env.JWT_SECRET}`).digest();
const encrypt = (text) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey(), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
};
const decrypt = (packed) => {
  const [iv, tag, data] = packed.split('.').map((s) => Buffer.from(s, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', secretKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
};

const getSetting = async (key) => (await AppSetting.findOne({ key }).lean())?.value;
const setSetting = (key, value) => AppSetting.updateOne({ key }, { value, updatedAt: new Date() }, { upsert: true });

// ===== חיבור =====
const authUrl = ({ state, redirectUri }) => {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    // בלי זה Google לא מחזיר refresh token בחיבור חוזר
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${params}`;
};

const tokenRequest = async (fields) => {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      ...fields,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, body };
};

let cached = null; // { token, expires }

const exchangeCode = async ({ code, redirectUri, userId }) => {
  const { ok, body } = await tokenRequest({ code, redirect_uri: redirectUri, grant_type: 'authorization_code' });
  if (!ok || !body.refresh_token) throw new DriveError('connect_failed', 'Google לא אישר את החיבור');
  await setSetting(TOKEN_KEY, { refresh: encrypt(body.refresh_token), by: String(userId), at: new Date() });
  // חשבון חדש: התיקיות של החשבון הקודם לא נגישות, ונוצרות מחדש
  await setSetting(FOLDERS_KEY, {});
  cached = body.access_token ? { token: body.access_token, expires: Date.now() + (body.expires_in - 60) * 1000 } : null;
};

const isConnected = async () => isConfigured() && Boolean((await getSetting(TOKEN_KEY))?.refresh);

const accessToken = async () => {
  if (cached && cached.expires > Date.now()) return cached.token;
  if (!isConfigured()) throw new DriveError('not_connected', 'היומן לא מחובר ל-Google Drive');
  const stored = await getSetting(TOKEN_KEY);
  if (!stored?.refresh) throw new DriveError('not_connected', 'היומן לא מחובר ל-Google Drive');
  let refresh;
  try {
    refresh = decrypt(stored.refresh);
  } catch {
    throw new DriveError('not_connected', 'צריך לחבר את היומן ל-Google Drive מחדש');
  }
  const { ok, body } = await tokenRequest({ refresh_token: refresh, grant_type: 'refresh_token' });
  if (!ok) {
    // הגישה בוטלה (או שהטוקן פג): צריך לחבר מחדש
    if (body.error === 'invalid_grant') throw new DriveError('not_connected', 'צריך לחבר את היומן ל-Google Drive מחדש');
    throw new DriveError('unavailable', 'Google Drive לא זמין כרגע');
  }
  cached = { token: body.access_token, expires: Date.now() + (body.expires_in - 60) * 1000 };
  return cached.token;
};

const driveFetch = async (url, options = {}) => {
  const token = await accessToken();
  let res;
  try {
    res = await fetch(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` } });
  } catch {
    throw new DriveError('unavailable', 'Google Drive לא זמין כרגע');
  }
  if (res.status === 401) cached = null;
  return res;
};

// ===== קבצים ותיקיות =====
const multipart = (metadata, buffer, type) => {
  const boundary = `royal${crypto.randomBytes(12).toString('hex')}`;
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${type}\r\n\r\n`),
    buffer || Buffer.alloc(0),
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  return { body, contentType: `multipart/related; boundary=${boundary}` };
};

const createFile = async (metadata, buffer) => {
  let res;
  if (buffer) {
    const { body, contentType } = multipart(metadata, buffer, 'image/jpeg');
    res = await driveFetch(UPLOAD_URL, { method: 'POST', headers: { 'Content-Type': contentType }, body });
  } else {
    res = await driveFetch(`${FILES_URL}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    });
  }
  if (!res.ok) throw new DriveError('unavailable', 'לא הצלחנו לשמור ב-Google Drive');
  return (await res.json()).id;
};

// תיקייה ראשית, ובתוכה תיקייה לכל יום ("2027-08-17 סנטוריני"). המזהים נשמרים במסד.
// כמה העלאות במקביל מחכות לאותה יצירה, כדי שלא ייווצרו שתי תיקיות לאותו יום
const pending = new Map();
const ensureFolder = (name, make) => {
  const key = tripKey(name);
  if (!pending.has(key)) {
    pending.set(key, (async () => {
      const folders = (await getSetting(FOLDERS_KEY)) || {};
      if (folders[key]) return folders[key];
      const id = await make();
      await setSetting(FOLDERS_KEY, { ...((await getSetting(FOLDERS_KEY)) || {}), [key]: id });
      return id;
    })().finally(() => pending.delete(key)));
  }
  return pending.get(key);
};

const rootFolder = () => ensureFolder('root', () => createFile({ name: rootName(), mimeType: FOLDER }));
const dayFolder = async (date) => {
  const root = await rootFolder();
  return ensureFolder(date, () => createFile({ name: `${date} ${placeOf(date)}`.trim(), mimeType: FOLDER, parents: [root] }));
};

// התמונות הקטנות (לרשימות באתר) נשמרות בתיקייה נפרדת, כדי שתיקיות הימים יכילו רק את התמונות עצמן
const thumbsFolder = async () => {
  const root = await rootFolder();
  return ensureFolder('thumbs', () => createFile({ name: 'תמונות קטנות לאתר', mimeType: FOLDER, parents: [root] }));
};

// שומר תמונה בתיקייה של היום (או הקטנה בתיקייה של הקטנות), ומחזיר את המזהה שלה ב-Drive
const uploadPhoto = async ({ date, name, buffer, thumb = false }) => {
  const folder = thumb ? await thumbsFolder() : await dayFolder(date);
  return createFile({ name, parents: [folder], mimeType: 'image/jpeg' }, buffer);
};

// התשובה של Drive עם הקובץ עצמו (להזרמה לדפדפן), או null אם הקובץ כבר לא קיים
const downloadPhoto = async (id) => {
  const res = await driveFetch(`${FILES_URL}/${encodeURIComponent(id)}?alt=media`);
  if (res.status === 404) return null;
  if (!res.ok) throw new DriveError('unavailable', 'Google Drive לא זמין כרגע');
  return res;
};

const deletePhoto = async (id) => {
  const res = await driveFetch(`${FILES_URL}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new DriveError('unavailable', 'לא הצלחנו למחוק מ-Google Drive');
};

module.exports = {
  DriveError,
  isConfigured,
  isConnected,
  authUrl,
  exchangeCode,
  uploadPhoto,
  downloadPhoto,
  deletePhoto,
  placeOf,
  // לבדיקות
  _encrypt: encrypt,
  _decrypt: decrypt,
};
