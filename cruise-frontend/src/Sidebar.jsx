import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BedDouble, CalendarDays, House, Menu, Camera, ClipboardList, Compass, Download, Globe, LifeBuoy, ListChecks,
  Map as MapIcon, Printer, Ship, ShoppingBag, Smartphone, Vote, Wrench,
} from 'lucide-react';
import FamilyMark from './FamilyMark';
import TripSwitcher from './TripSwitcher';
import { clearSession, useUser } from './session';
import { isStandalone } from './installPrompt';
import { features } from './tripSchedule';
import { pathAllowed, tripWord } from './tripFeatures';
import { inGroup, tabsFor } from './pageGroups';

// הניווט של האתר: סרגל עליון. במחשב הקבוצות נפתחות כתפריטים מהסרגל;
// בטלפון כפתור התפריט פותח מגירה מהצד עם אותן קבוצות.
// התפריט מחולק לקבוצות לפי נושא, כדי שיהיה קל למצוא דף בלי לקרוא רשימה ארוכה אחת.
// האייקונים מצוירים בקו אחיד (lucide), כך שהם נראים אותו דבר בכל מכשיר, בניגוד לאימוג׳י
const MENU_GROUPS = [
  {
    // מה שמשתמשים בו כל יום, לפני הטיול ובמהלכו
    id: 'trip',
    title: 'הטיול',
    items: [
      { path: '/schedule', label: 'לו״ז', icon: CalendarDays },
      { path: '/plan', label: 'תוכנית הטיול', icon: ClipboardList },
      // משימות, הצ׳ק ליסט האישי והמסמכים, כדף אחד עם לשוניות (pageGroups.js)
      { group: 'prep', label: 'הכנות', icon: ListChecks },
      { path: '/polls', label: 'סקרים', icon: Vote },
      { path: '/journal', label: 'יומן זיכרונות', icon: Camera },
    ],
  },
  {
    // לאן נוסעים ואיפה גרים
    id: 'ship',
    title: 'המסלול והספינה',
    items: [
      // רשימת ימי ההפלגה והמפה, כדף אחד עם לשוניות (pageGroups.js)
      { group: 'route', label: 'המסלול', icon: MapIcon },
      { path: '/guides', label: 'מדריכי יעדים', icon: Compass },
      { path: '/odyssey', label: 'על האודיסי', icon: Ship },
      // פרטי החדר והצ׳ק ליסט שלו, כדף אחד עם לשוניות
      { group: 'cabin', label: 'החדר', icon: BedDouble },
    ],
  },
  {
    // השאר, והכלים שמשתמשים בהם פעם אחת בסוף הרשימה
    id: 'mine',
    title: 'עוד',
    items: [
      { path: '/shopping', label: 'מזכרות וקניות', icon: ShoppingBag },
      // כל הטיולים שלי, מעבר ביניהם, הצטרפות לטיול נוסף והטיולים שהסתיימו (MyTrips.jsx)
      { path: '/trips', label: 'הטיולים שלי', icon: Globe },
      // שומר בטלפון את כל מה שצריך בלי אינטרנט, לפני העלייה לספינה (PrepareOffline.jsx)
      { path: '/prepare', label: 'להתכונן להפלגה', icon: Download },
      // דף A4 עם הימים, שעות החזרה לספינה, החדר והטלפונים, למקרה שהטלפון נגמר (PrintBackup.jsx)
      { path: '/print', label: 'דף לגיבוי בהדפסה', icon: Printer },
    ],
  },
];

// חירום תמיד בהישג יד: קישור קבוע בסרגל (בכל מסך) ופריט ראשון במגירה
const EMERGENCY_ITEM = { path: '/emergency', label: 'חירום ומידע חשוב', icon: LifeBuoy };

// דף ההסבר על התקנה כאפליקציה. לא מוצג כשהאתר כבר פתוח כאפליקציה
const INSTALL_ITEM = { path: '/install', label: 'להתקין כאפליקציה', icon: Smartphone };

// הסרגל התחתון בטלפון: הדפים שפותחים הכי הרבה, בלחיצה אחת. "עוד" פותח את המגירה עם כל השאר
const BOTTOM_ITEMS = [
  { path: '/', label: 'בית', icon: House, exact: true },
  { path: '/schedule', label: 'לו״ז', icon: CalendarDays },
  { path: '/plan', label: 'תוכנית', icon: ClipboardList },
  { group: 'prep', label: 'הכנות', icon: ListChecks },
];

// כלי הניהול מוצגים בתפריט רק למנהלים (מנהלי האתר ומנהלי המשפחות), כפריט אחד שמוביל לדף שמרכז את כולם
// (AdminHome.jsx, adminPages.js). הפריט מסומן בכל אחד מדפי הניהול
const ADMIN_GROUP = {
  id: 'admin',
  title: 'ניהול',
  items: [{ path: '/admin', label: 'כלי הניהול', icon: Wrench, match: ['/admin', '/updates'] }],
};

const isActivePath = (pathname, path) => pathname === path || pathname.startsWith(`${path}/`);

// פריט של קבוצת דפים (pageGroups.js) מוביל ללשונית הראשונה שלה, ומסומן בכל אחת מהלשוניות
const isActiveItem = (pathname, item) => {
  if (item.exact) return pathname === item.path;
  if (item.group) return inGroup(pathname, item.group, features);
  return (item.match ?? [item.path]).some((path) => isActivePath(pathname, path));
};

const withGroupPath = (item) => (item.group ? { ...item, path: tabsFor(item.group, features)[0]?.path } : item);

// התפריט לפי הטיול שמוצג (tripFeatures.js): בטיול שאינו ההפלגה שלנו אין את הדפים שנכתבו לה
// (האודיסי, המדריכים והמסלול), ובטיול שאינו הפלגה הקבוצה נקראת "המסלול והחדר" והמילה "הפלגה" מתחלפת ב"טיול"
const forTrip = (groups) => groups
  .map((g) => ({
    ...g,
    title: g.id === 'ship' && !features.cruise ? 'המסלול והחדר' : g.title,
    items: g.items
      .map(withGroupPath)
      .filter((item) => item.path && pathAllowed(item.path, features))
      .map((item) => (item.path === '/prepare' ? { ...item, label: `להתכונן ל${tripWord(features)}` } : item)),
  }))
  .filter((g) => g.items.length);

const menuGroups = (user) => {
  const groups = forTrip(isStandalone()
    ? MENU_GROUPS
    : MENU_GROUPS.map((g) => (g.id === 'mine' ? { ...g, items: [...g.items, INSTALL_ITEM] } : g)));
  if (!user?.isAdmin) return groups;
  return [...groups, ADMIN_GROUP];
};

const Sidebar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false); // המגירה בטלפון
  const [menu, setMenu] = useState(null); // הקבוצה הפתוחה בסרגל העליון (במחשב)
  const topnav = useRef(null);
  const user = useUser();
  const groups = menuGroups(user);

  const closeAll = () => {
    setDrawerOpen(false);
    setMenu(null);
  };

  // סגירה עם Escape, ובלחיצה מחוץ לתפריט הפתוח
  useEffect(() => {
    if (!drawerOpen && !menu) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // Escape סוגר את התפריט ומחזיר את הפוקוס לכפתור שפתח אותו
      topnav.current?.querySelector('[aria-expanded="true"]')?.focus();
      setDrawerOpen(false);
      setMenu(null);
    };
    const onPointer = (e) => {
      if (!topnav.current?.contains(e.target)) setMenu(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [drawerOpen, menu]);

  const handleLogout = () => {
    closeAll();
    clearSession();
    navigate('/login');
  };

  const pageLink = (item, className) => (
    <Link
      to={item.path}
      className={className}
      aria-current={isActiveItem(location.pathname, item) ? 'page' : undefined}
      onClick={closeAll} // סגירת התפריט אחרי מעבר עמוד
    >
      <item.icon className="nav__icon" size={20} strokeWidth={1.9} aria-hidden="true" />
      {item.label}
    </Link>
  );

  return (
    <>
      <header className="topbar">
        {/* הלוגו הוא הכפתור לדף הראשי (הספירה לאחור) */}
        <Link
          to="/"
          className="brand"
          aria-label="ההפלגה שלנו · דף הבית"
          aria-current={location.pathname === '/' ? 'page' : undefined}
          onClick={() => {
            closeAll();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <FamilyMark compact />
        </Link>

        {/* מחשב: הקבוצות בסרגל, כל אחת נפתחת לתפריט */}
        <nav className="topnav" aria-label="ניווט ראשי" ref={topnav}>
          {groups.map((group) => {
            const open = menu === group.id;
            const current = group.items.some((item) => isActiveItem(location.pathname, item));
            // קבוצה עם דף אחד (ניהול) היא קישור ישיר, בלי תפריט שנפתח
            if (group.items.length === 1) {
              return (
                <div key={group.id} className="topnav__group">
                  <Link
                    to={group.items[0].path}
                    className={`topnav__button${current ? ' is-current' : ''}`}
                    aria-current={current ? 'page' : undefined}
                    onClick={closeAll}
                  >
                    {group.title}
                  </Link>
                </div>
              );
            }
            return (
              <div
                key={group.id}
                className="topnav__group"
                onBlur={(e) => {
                  // יציאה מהתפריט עם Tab סוגרת אותו
                  if (open && !e.currentTarget.contains(e.relatedTarget)) setMenu(null);
                }}
              >
                <button
                  type="button"
                  className={`topnav__button${current ? ' is-current' : ''}`}
                  aria-expanded={open}
                  aria-controls={`topnav-${group.id}`}
                  onClick={() => setMenu(open ? null : group.id)}
                >
                  {group.title}
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2.5 4.5 6 8l3.5-3.5" />
                  </svg>
                </button>
                <ul id={`topnav-${group.id}`} className="topnav__menu" hidden={!open}>
                  {group.items.map((item) => (
                    <li key={item.path}>{pageLink(item, 'topnav__link')}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="topbar__end">
          <Link
            to="/emergency"
            className="topbar__emergency"
            aria-label="חירום ומידע חשוב"
            aria-current={location.pathname === '/emergency' ? 'page' : undefined}
            onClick={closeAll}
          >
            <LifeBuoy size={18} strokeWidth={2} aria-hidden="true" />
            <span className="topbar__emergency-label">חירום</span>
          </Link>
          <Link
            to="/search"
            className="topbar__icon"
            aria-label="חיפוש"
            aria-current={location.pathname === '/search' ? 'page' : undefined}
            onClick={closeAll}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </Link>
          {user && (
            <div className="topbar__user">
              <Link
                to="/profile"
                className="topbar__name"
                aria-current={location.pathname === '/profile' ? 'page' : undefined}
                onClick={closeAll}
              >
                {user.name}
              </Link>
              <button type="button" className="topbar__logout" onClick={handleLogout}>התנתקות</button>
              <TripSwitcher className="trip-switcher--topbar" />
            </div>
          )}
          <button
            type="button"
            className="menu-button"
            aria-expanded={drawerOpen}
            aria-controls="site-nav"
            aria-label={drawerOpen ? 'סגירת תפריט' : 'פתיחת תפריט'}
            onClick={() => setDrawerOpen((o) => !o)}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {drawerOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </header>

      {/* טלפון: סרגל קבוע בתחתית המסך */}
      <nav className="bottom-nav" aria-label="ניווט מהיר">
        {BOTTOM_ITEMS.map(withGroupPath).filter((item) => item.path && pathAllowed(item.path, features)).map((item) => {
          const current = !drawerOpen && isActiveItem(location.pathname, item);
          return (
            <Link
              key={item.label}
              to={item.path}
              className="bottom-nav__item"
              aria-current={current ? 'page' : undefined}
              onClick={() => {
                closeAll();
                if (item.path === '/') window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <item.icon size={22} strokeWidth={1.9} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className="bottom-nav__item"
          aria-expanded={drawerOpen}
          aria-controls="site-nav"
          onClick={() => setDrawerOpen((o) => !o)}
        >
          <Menu size={22} strokeWidth={1.9} aria-hidden="true" />
          <span>עוד</span>
        </button>
      </nav>

      <div className={`scrim${drawerOpen ? ' is-open' : ''}`} onClick={() => setDrawerOpen(false)} aria-hidden="true" />

      {/* טלפון: מגירה מהצד עם כל הדפים */}
      <aside id="site-nav" className={`sidebar${drawerOpen ? ' is-open' : ''}`}>
        <nav className="sidebar__nav" aria-label="כל הדפים">
          <div className="nav-group">
            <ul className="nav">
              <li>{pageLink(EMERGENCY_ITEM, 'nav__link nav__link--emergency')}</li>
            </ul>
          </div>
          {groups.map((group) => (
            <div key={group.id} className="nav-group" role="group" aria-labelledby={`nav-${group.id}`}>
              <p id={`nav-${group.id}`} className="nav-group__title">{group.title}</p>
              <ul className="nav">
                {group.items.map((item) => (
                  <li key={item.path}>{pageLink(item, 'nav__link')}</li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="sidebar__footer">
          {user ? (
            <>
              <strong>{user.name}</strong>
              {user.cabinNumber && <span>חדר {user.cabinNumber}</span>}
              <TripSwitcher />
              <div className="sidebar__actions">
                <Link
                  to="/profile"
                  className="link-button"
                  aria-current={location.pathname === '/profile' ? 'page' : undefined}
                  onClick={closeAll}
                >
                  הפרופיל שלי
                </Link>
                <button type="button" className="link-button" onClick={handleLogout}>התנתקות</button>
              </div>
            </>
          ) : (
            <Link to="/login" className="link-button">התחברות לנוסעים</Link>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
