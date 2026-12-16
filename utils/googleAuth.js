const crypto = require('crypto');

// אימות "התחברות עם גוגל" (Google Identity Services). האתר מקבל מגוגל ID token חתום (JWT),
// והשרת בודק אותו כאן לבד, בלי ספרייה נוספת: חתימת RS256 מול המפתחות הציבוריים של גוגל,
// שהטוקן הונפק לאתר שלנו (aud = GOOGLE_CLIENT_ID), על ידי גוגל, ושלא פג.
// צריך רק את GOOGLE_CLIENT_ID (אותו מזהה של יומן הזיכרונות, utils/drive.js). הסוד לא נחוץ כאן
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const CLOCK_SKEW = 60; // שניות של סטייה בשעון שמותר לקבל
const DEFAULT_CACHE = 60 * 60 * 1000;

const clientId = () => process.env.GOOGLE_CLIENT_ID || '';
const isConfigured = () => Boolean(clientId());

class GoogleTokenError extends Error {}

// המפתחות של גוגל מתחלפים מדי פעם. שומרים אותם בזיכרון לפי Cache-Control, וטוענים מחדש
// כשמגיע טוקן עם מפתח (kid) שלא מכירים
let cache = { keys: null, until: 0 };
let fetchKeys = async () => {
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Google certs: ${res.status}`);
  const maxAge = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
  const body = await res.json();
  return { keys: body.keys || [], ttl: maxAge ? Number(maxAge[1]) * 1000 : DEFAULT_CACHE };
};

// טוען מחדש בגלל מפתח לא מוכר לכל היותר פעם בדקה, כדי שטוקנים מזויפים לא יגרמו לפנייה לגוגל בכל בקשה
const REFETCH_GAP = 60 * 1000;
let fetchedAt = 0;
const keyFor = async (kid) => {
  const find = () => cache.keys?.find((k) => k.kid === kid);
  const expired = Date.now() > cache.until;
  if (expired || (!find() && Date.now() - fetchedAt > REFETCH_GAP)) {
    const { keys, ttl } = await fetchKeys();
    cache = { keys, until: Date.now() + ttl };
    fetchedAt = Date.now();
  }
  return find();
};

const decodePart = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

// מחזיר את פרטי החשבון מהטוקן, או זורק GoogleTokenError אם הוא לא תקין
const verifyGoogleToken = async (credential) => {
  if (!isConfigured()) throw new GoogleTokenError('not configured');
  if (typeof credential !== 'string' || credential.length > 4096) throw new GoogleTokenError('bad token');
  const parts = credential.split('.');
  if (parts.length !== 3) throw new GoogleTokenError('bad token');

  let header;
  let payload;
  try {
    header = decodePart(parts[0]);
    payload = decodePart(parts[1]);
  } catch {
    throw new GoogleTokenError('bad token');
  }
  // רק RS256: לא מקבלים none או אלגוריתם אחר שהטוקן "מבקש"
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new GoogleTokenError('bad algorithm');

  const jwk = await keyFor(header.kid);
  if (!jwk) throw new GoogleTokenError('unknown key');
  const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'));
  if (!ok) throw new GoogleTokenError('bad signature');

  const now = Math.floor(Date.now() / 1000);
  if (!ISSUERS.has(payload.iss)) throw new GoogleTokenError('bad issuer');
  if (payload.aud !== clientId()) throw new GoogleTokenError('bad audience');
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW < now) throw new GoogleTokenError('expired');
  if (typeof payload.iat === 'number' && payload.iat - CLOCK_SKEW > now) throw new GoogleTokenError('not yet valid');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new GoogleTokenError('no subject');

  return {
    googleId: payload.sub,
    email: String(payload.email || '').trim().toLowerCase(),
    // גוגל מאשר שהמייל שייך לבעל החשבון. בלי זה לא מחברים לפי מייל
    emailVerified: payload.email_verified === true || payload.email_verified === 'true',
    firstName: String(payload.given_name || '').trim(),
    lastName: String(payload.family_name || '').trim(),
  };
};

// לבדיקות בלבד: מפתחות במקום אלה של גוגל
const setKeysForTests = (keys) => {
  fetchKeys = async () => ({ keys, ttl: DEFAULT_CACHE });
  cache = { keys: null, until: 0 };
  fetchedAt = 0;
};

module.exports = { verifyGoogleToken, isConfigured, clientId, GoogleTokenError, setKeysForTests };
