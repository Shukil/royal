// הקישור האישי ליומן שמתעדכן לבד (השרת: routes/calendarFeed.js).
// Apple ו-Outlook נרשמים לקישור webcal, ו-Google מקבל אותו בכתובת "הוספה לפי כתובת URL"
export const webcalUrl = (url) => String(url).replace(/^https?:\/\//, 'webcal://');

export const googleSubscribeUrl = (url) =>
  `https://calendar.google.com/calendar/r?${new URLSearchParams({ cid: webcalUrl(url) })}`;
