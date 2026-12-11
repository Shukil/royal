// פתיחת הצ׳אט של "שאלות מהירות" מכל מקום באתר (HelperChat.jsx מאזין לאירוע)
export const OPEN_EVENT = 'helper-chat:open';
export const openHelperChat = () => window.dispatchEvent(new Event(OPEN_EVENT));
