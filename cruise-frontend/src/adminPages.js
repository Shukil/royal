import { Bug, ClipboardCheck, Luggage, Megaphone, MessageCircleQuestionMark, Users, Wrench } from 'lucide-react';

// כלי הניהול. בתפריט יש להם פריט אחד, "ניהול", שמוביל לדף שמרכז את כולם (AdminHome.jsx).
// השרת קובע מי מנהל וגם חוסם את הדפים עצמם
export const ADMIN_PAGES = [
  { path: '/admin/announcements', label: 'הודעה לכולם', hint: 'הודעה שמופיעה בראש האתר ונשלחת כהתראה', icon: Megaphone },
  { path: '/admin/families', label: 'ניהול משפחות', hint: 'משפחות, חדרים, מנהלים ופרטי הנוסעים', icon: Users },
  { path: '/admin/readiness', label: 'מי מוכן לטיול', hint: 'מי הפעיל התראות, התקין ושמר הכול', icon: ClipboardCheck },
  { path: '/admin/helper', label: 'פרטים לצ׳אט', hint: 'מה עוזר הטיול יודע לענות', icon: MessageCircleQuestionMark },
  { path: '/admin/errors', label: 'תקלות באתר', hint: 'שגיאות שקרו אצל הנוסעים', icon: Bug },
  // רק למנהלי האתר (ADMIN_EMAILS), לא למנהלי משפחות
  { path: '/admin/trips', label: 'טיולים', hint: 'טיולים חדשים, ימים, ערים והגדרות', icon: Luggage, siteAdminOnly: true },
  { path: '/updates', label: 'עדכוני האתר', hint: 'מה השתנה באתר ומה עוד צריך הגדרה', icon: Wrench },
];

export const adminPagesFor = (user) =>
  (user?.isAdmin ? ADMIN_PAGES.filter((p) => !p.siteAdminOnly || user.isSiteAdmin) : []);
