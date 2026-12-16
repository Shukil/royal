// קובץ יומן (iCalendar, RFC 5545) ללו"ז של הטיול, בשביל הקישור האישי שמתעדכן לבד (routes/calendarFeed.js).
// כמו באתר (cruise-frontend/src/calendar.js): השעות הן השעה המקומית של היעד, ונשמרות כשעה "צפה"
// (בלי אזור זמן), כך ש-19:00 מופיע כ-19:00 בכל מקום שבו הטלפון נמצא
const DEFAULT_MINUTES = 60;
const pad = (n) => String(n).padStart(2, '0');
const compactDate = (date) => date.replaceAll('-', '');

const nextDay = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
};

const stamp = (date, time, addMinutes = 0) => {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, hh, mm + addMinutes));
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`;
};

const range = (ev) => {
  if (ev.allDay || !ev.time) return { start: compactDate(ev.date), end: nextDay(ev.date), allDay: true };
  return {
    start: stamp(ev.date, ev.time),
    end: ev.endTime ? stamp(ev.date, ev.endTime) : stamp(ev.date, ev.time, DEFAULT_MINUTES),
    allDay: false,
  };
};

const escapeIcs = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// אף שורה לא עוברת 75 בתים ב-UTF-8, ולא חותכים באמצע תו
const fold = (line) => {
  const out = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    if (bytes + size > 75) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n');
};

const utcStamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// events: { id, title, date, allDay, time, endTime, location, description, updatedAt }
const icsFeed = ({ name, events, url, now = new Date() }) => {
  const dtstamp = utcStamp(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Family Trips//Schedule//HE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(name)}`,
    // כל כמה זמן לבקש עדכון (Apple ו-Outlook מכבדים את זה; Google מעדכן בקצב שלו)
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    ...events.flatMap((ev) => {
      const { start, end, allDay } = range(ev);
      const details = [ev.description, url && `פרטים, אישור הגעה ותגובות: ${url}`].filter(Boolean).join('\n\n');
      return [
        'BEGIN:VEVENT',
        `UID:${ev.id}@family-trips`,
        `DTSTAMP:${dtstamp}`,
        ev.updatedAt && `LAST-MODIFIED:${utcStamp(new Date(ev.updatedAt))}`,
        allDay ? `DTSTART;VALUE=DATE:${start}` : `DTSTART:${start}`,
        allDay ? `DTEND;VALUE=DATE:${end}` : `DTEND:${end}`,
        `SUMMARY:${escapeIcs(ev.title)}`,
        ev.location && `LOCATION:${escapeIcs(ev.location)}`,
        details && `DESCRIPTION:${escapeIcs(details)}`,
        url && `URL:${url}`,
        'END:VEVENT',
      ];
    }),
    'END:VCALENDAR',
  ].filter(Boolean);
  return `${lines.map(fold).join('\r\n')}\r\n`;
};

module.exports = { icsFeed, fold, escapeIcs };
