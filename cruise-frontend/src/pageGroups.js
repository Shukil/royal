import { pathAllowed } from './tripFeatures';

// דפים קרובים שמוצגים כדף אחד עם לשוניות (PageTabs.jsx), וכפריט אחד בתפריט (Sidebar.jsx).
// כל דף נשאר בכתובת שלו, כך שקישורים ישנים ממשיכים לעבוד, והלשוניות רק מחברות ביניהם.
// בטיול שאינו ההפלגה שלנו חלק מהדפים מוסתרים (tripFeatures.js), ואז נשארות רק הלשוניות שמותרות בו
// בלי React ובלי דפדפן, כדי שאפשר יהיה לבדוק (pageGroups.test.js)
export const PAGE_GROUPS = {
  route: {
    title: 'המסלול',
    tabs: [
      { path: '/itinerary', label: 'ימי ההפלגה' },
      { path: '/route', label: 'מפה' },
    ],
  },
  // כל מה שצריך לסגור לפני הטיול: המשימות המשותפות, הרשימה האישית, המסמכים והטיסות והלינה של המשפחה
  prep: {
    title: 'הכנות',
    tabs: [
      { path: '/tasks', label: 'משימות' },
      { path: '/personal-checklist', label: 'הצ׳ק ליסט שלי' },
      { path: '/documents', label: 'מסמכים' },
      { path: '/travel', label: 'טיסות ולינה' },
    ],
  },
  cabin: {
    title: 'החדר',
    tabs: [
      { path: '/cabin', label: 'פרטי החדר' },
      { path: '/cabin-checklist', label: 'צ׳ק ליסט החדר' },
    ],
  },
};

const under = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

// הלשוניות של הקבוצה שמותרות בטיול שמוצג
export const tabsFor = (group, features) =>
  (PAGE_GROUPS[group]?.tabs ?? []).filter((t) => pathAllowed(t.path, features));

// האם הכתובת היא אחת הלשוניות של הקבוצה (כדי לסמן את הפריט בתפריט)
export const inGroup = (pathname, group, features) =>
  tabsFor(group, features).some((t) => under(pathname, t.path));
