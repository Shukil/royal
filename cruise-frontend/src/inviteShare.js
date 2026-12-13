import { inviteLink } from './tripSelection';

// ההודעה שנשלחת עם קישור ההזמנה לטיול (InviteShare.jsx): שם הטיול, התאריכים והקישור.
// בלי React, כדי שאפשר יהיה לבדוק (inviteShare.test.js)

const short = (date) => date.split('-').reverse().slice(0, 2).join('.');

// "12–19.08.2027", "28.08–03.09.2027", או יום אחד "12.08.2027"
export const inviteDates = (start, end) => {
  if (!start) return '';
  const year = (end || start).slice(0, 4);
  if (!end || end === start) return `${short(start)}.${year}`;
  const from = start.slice(0, 7) === end.slice(0, 7) ? start.slice(8) : short(start);
  return `${from}–${short(end)}.${year}`;
};

export const inviteMessage = ({ name, start, end, code, origin }) => {
  const dates = inviteDates(start, end);
  const trip = name ? `ל${name}` : 'לטיול שלנו';
  return {
    title: name || 'הזמנה לטיול',
    text: `מזמינים אותך להצטרף ${trip}${dates ? ` (${dates})` : ''}. בקישור אפשר להירשם, ומי שכבר יש לו חשבון מצטרף איתו:`,
    url: inviteLink(code, origin),
  };
};

// כשהדפדפן לא יודע לפתוח את חלון השיתוף של הטלפון (למשל במחשב): הודעה מוכנה בוואטסאפ
export const whatsappUrl = ({ text, url }) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;

export const canShare = (nav = typeof navigator === 'undefined' ? null : navigator) => typeof nav?.share === 'function';
