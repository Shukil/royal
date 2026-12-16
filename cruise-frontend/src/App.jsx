import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { BrowserRouter as Router, Navigate, Routes, Route, useLocation, useNavigationType } from 'react-router-dom';
import Home from './Home';
import Login from './Login';
import Sidebar from './Sidebar';
import OfflineBanner from './OfflineBanner';
import UpdatePrompt from './UpdatePrompt';
import ErrorBoundary from './ErrorBoundary';
import HelperChat from './HelperChat';
import AnnouncementBanner from './AnnouncementBanner';
import WhatsNew from './WhatsNew';
import api, { serverReachable } from './api';
import useOutboxSync from './useOutboxSync';
import { useReadinessReport } from './readiness';
import { creditOf, pageTheme, pageTitle } from './pageTheme';
import { features } from './tripSchedule';
import { pathAllowed } from './tripFeatures';
import {
  clearSession, confirmLogOut, getLastActivity, getToken, saveLastActivity, saveToken, saveUser, shouldLogOut, shouldRenew, tokenInfo,
  useToken, useUser,
} from './session';

// כל דף נטען רק כשנכנסים אליו, כדי שהכניסה הראשונה תהיה מהירה גם באינטרנט האיטי של הספינה.
// דף הבית וההתחברות נטענים מיד, כי הם הדפים הראשונים שרואים. האפליקציה המותקנת שומרת מראש
// את כל הדפים (vite.config.js), כך שגם בלי אינטרנט הם נפתחים
const Schedule = lazy(() => import('./Schedule'));
const EventPage = lazy(() => import('./EventPage'));
const Polls = lazy(() => import('./Polls'));
const Journal = lazy(() => import('./Journal'));
const MemoryBook = lazy(() => import('./MemoryBook'));
const Register = lazy(() => import('./Register'));
const CabinDetails = lazy(() => import('./CabinDetails'));
const PersonalChecklist = lazy(() => import('./PersonalChecklist'));
const CabinChecklist = lazy(() => import('./CabinChecklist'));
const RomeGuide = lazy(() => import('./RomeGuide'));
const OdysseyInfo = lazy(() => import('./OdysseyInfo'));
const Itinerary = lazy(() => import('./Itinerary'));
const Guides = lazy(() => import('./Guides'));
const DestinationGuide = lazy(() => import('./DestinationGuide'));
const Emergency = lazy(() => import('./Emergency'));
const Install = lazy(() => import('./Install'));
const ForgotPassword = lazy(() => import('./ForgotPassword'));
const ResetPassword = lazy(() => import('./ResetPassword'));
const VerifyEmail = lazy(() => import('./VerifyEmail'));
const Plan = lazy(() => import('./Plan'));
const Tasks = lazy(() => import('./Tasks'));
const Updates = lazy(() => import('./Updates'));
const Profile = lazy(() => import('./Profile'));
const AdminFamilies = lazy(() => import('./AdminFamilies'));
const AdminAnnouncements = lazy(() => import('./AdminAnnouncements'));
const AdminHelper = lazy(() => import('./AdminHelper'));
const AdminErrors = lazy(() => import('./AdminErrors'));
const AdminHome = lazy(() => import('./AdminHome'));
const AdminReadiness = lazy(() => import('./AdminReadiness'));
const AdminTrips = lazy(() => import('./AdminTrips'));
const Documents = lazy(() => import('./Documents'));
const Travel = lazy(() => import('./Travel'));
// החיפוש טוען את תוכן כל הדפים, אז גם הוא נטען רק כשנכנסים אליו
const Search = lazy(() => import('./Search'));
const PrepareOffline = lazy(() => import('./PrepareOffline'));
const PrintBackup = lazy(() => import('./PrintBackup'));
const ShoppingList = lazy(() => import('./ShoppingList'));
const MyTrips = lazy(() => import('./MyTrips'));
const Join = lazy(() => import('./Join'));
const RouteMap = lazy(() => import('./RouteMap'));

// עמודים שמוצגים בלי התפריט הצדדי. רק הם פתוחים למי שלא מחובר; כל השאר מעבירים להתחברות
const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'];

// מעבר לדף חדש מתחיל מראש הדף. לא בקישור לעוגן בתוך הדף (#), ולא בחזרה אחורה,
// שבה נשארים במקום שבו היינו
const useScrollToTopOnNavigate = () => {
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    if (navigationType === 'POP') return undefined;
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    // קישור מדף אחר לעוגן (למשל מתוצאת חיפוש): הדפדפן לא גולל לבד, אז גוללים כשהקטע מופיע
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    let timer;
    const tick = () => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView();
      else if (tries++ < 20) timer = setTimeout(tick, 50);
    };
    tick();
    return () => clearTimeout(timer);
  }, [pathname, hash, navigationType]);
};

// בכל טעינה של האתר: פרטי המשתמש העדכניים מהשרת (חדר, משפחה), שגם מעירים את השרת מוקדם.
// טוקן שכבר לא תקף (למשל אחרי החלפת סיסמה במכשיר אחר) מנתק את המכשיר הזה.
// בלי התחברות רק מעירים את השרת, כדי שההתחברות עצמה תהיה מהירה
const useFreshSession = () => {
  useEffect(() => {
    if (!navigator.onLine) return;
    if (!getToken()) {
      api.get('/health').catch(() => {});
      return;
    }
    api.get('/auth/me')
      .then((res) => saveUser(res.data.user))
      .catch((err) => {
        if (err.response?.status === 401) clearSession();
      });
  }, []);
};

// ===== משך ההתחברות =====
// בלי "השאר אותי מחובר" הטוקן תקף ל-15 דקות. כל עוד משתמשים באתר (לחיצה, הקלדה, גלילה) ונשארו
// פחות מ-10 דקות, מבקשים מהשרת טוקן חדש ל-15 דקות נוספות. עם "השאר אותי מחובר" הטוקן תקף ל-30 יום
// (ולפני הטיול עד אחרי הטיול), ומתחדש פעם ביום כשיש אינטרנט, כך שמי שמשתמש באתר לא מתנתק.
// בלי אינטרנט (על הספינה) לא מנתקים בכלל: מי שנעלם לו האינטרנט נשאר עם הלו״ז, שעת החזרה לספינה
// ומידע החירום השמורים, ואי אפשר להתחבר מחדש בלי שרת. גם כשהטלפון מחובר ל-Wi-Fi של הספינה בלי
// אינטרנט: לפני ניתוק בודקים שהשרת עונה (confirmLogOut), ואם לא, נשארים מחוברים ובודקים שוב אחר כך
const CHECK_EVERY = 30 * 1000;
const SAVE_ACTIVITY_EVERY = 15 * 1000;
// בדיקה שהשרת עונה לפני ניתוק: לכל היותר פעם בשתי דקות, כדי לא לבזבז את האינטרנט בתשלום
const CONFIRM_EVERY = 2 * 60 * 1000;
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'];

const useSessionTimeout = (token) => {
  useEffect(() => {
    const info = token && tokenInfo(token);
    if (!info) return undefined;

    // הפעילות האחרונה: מה שנשמר במכשיר, אבל לא לפני ההתחברות הנוכחית
    let lastActivity = Math.max(getLastActivity(), info.issued || 0);
    let renewing = false;
    let lastTry = 0;
    let confirming = false;
    let lastConfirm = 0;

    const renewIfNeeded = () => {
      const now = Date.now();
      if (renewing || !shouldRenew(info, { now, online: navigator.onLine, lastTry })) return;
      renewing = true;
      lastTry = now;
      api.post('/auth/refresh')
        .then((res) => res.data.token && saveToken(res.data.token))
        .catch(() => {})
        .finally(() => {
          renewing = false;
        });
    };

    // 15 דקות בלי שימוש, או טוקן שפג (שכבר לא יעבוד בשרת): מתנתקים, אבל רק אם השרת עונה (ראו למעלה)
    const check = () => {
      const now = Date.now();
      if (!shouldLogOut(info, { now, lastActivity, online: navigator.onLine })) return;
      if (confirming || now - lastConfirm < CONFIRM_EVERY) return;
      confirming = true;
      lastConfirm = now;
      confirmLogOut(token, serverReachable).finally(() => {
        confirming = false;
      });
    };

    const onActivity = () => {
      const now = Date.now();
      if (now - lastActivity > SAVE_ACTIVITY_EVERY) saveLastActivity(now);
      lastActivity = now;
      renewIfNeeded();
    };
    // חזרה לאתר או חזרת החיבור: בודקים מיד (טיימרים מתעכבים כשהטלפון ברקע), ומחדשים אם צריך
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      check();
      renewIfNeeded();
    };

    check();
    renewIfNeeded();
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('online', onReturn);
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true, capture: true }));

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('online', onReturn);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
    };
  }, [token]);
};

// דפים שנכתבו להפלגה שלנו לא נפתחים בטיול אחר, וחלק שמנהל הטיול כיבה לא נפתח בטיול הזה (tripFeatures.js),
// גם מקישור ישן: עוברים לדף הבית
const onlyFor = (path, element) => (pathAllowed(path, features) ? element : <Navigate to="/" replace />);

const AppLayout = () => {
  const location = useLocation();
  useScrollToTopOnNavigate();
  useFreshSession();
  const user = useUser();
  const token = useToken();
  useSessionTimeout(token);
  const loggedIn = Boolean(user && token);
  // סימונים שנשמרו בטלפון בלי חיבור נשלחים לשרת כשהחיבור חוזר (outbox.js)
  useOutboxSync(loggedIn ? user : null);
  // ההכנות לטיול (מותקן כאפליקציה, נשמר להפלגה) לדף "מי מוכן לטיול" של המנהלים (readiness.js)
  useReadinessReport(loggedIn ? user : null);
  // קישור הזמנה לטיול (Join.jsx) פתוח גם למי שלא מחובר, כדי שיוכל לבחור בין הרשמה להתחברות
  const hideSidebar = AUTH_PATHS.includes(location.pathname) || (location.pathname === '/join' && !loggedIn);
  useEffect(() => {
    document.title = pageTitle(location.pathname);
  }, [location.pathname]);
  // צבע ותמונה לכותרת הדף, לפי הכתובת (styles/card.css)
  const theme = pageTheme(location.pathname);
  const heroStyle = theme.hero
    ? { '--hero': `url("${theme.hero.src}")`, '--hero-credit': JSON.stringify(creditOf(theme.hero)) }
    : undefined;

  // מי שלא מחובר לא רואה שום דבר באתר חוץ מדפי ההתחברות. אחרי ההתחברות חוזרים לדף שביקשו
  if (!loggedIn && !hideSidebar) {
    const from = location.pathname + location.search + location.hash;
    return <Navigate to="/login" replace state={from === '/' ? undefined : { from }} />;
  }
  // מי שכבר מחובר לא צריך את דפי ההתחברות וההרשמה
  if (loggedIn && (location.pathname === '/login' || location.pathname === '/register')) {
    return <Navigate to="/" replace />;
  }

  return (
    <>
      <a href="#main" className="skip-link">דלג לתוכן הראשי</a>
      {!hideSidebar && <Sidebar />}

      {/* אזור התוכן הראשי - לוקח בחשבון את רוחב התפריט */}
      <main
        id="main"
        tabIndex={-1}
        className={hideSidebar ? 'app-main app-main--bare' : 'app-main'}
        data-group={theme.group}
        data-hero={theme.hero ? '' : undefined}
        style={heroStyle}
      >
        <OfflineBanner />
        <UpdatePrompt />
        {loggedIn && <AnnouncementBanner compact={location.pathname !== '/'} />}
        {loggedIn && location.pathname === '/' && <WhatsNew />}
        {/* תקלה בדף מציגה מסך שגיאה עם דרך חזרה, ומעבר לדף אחר מתחיל מחדש */}
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<p className="empty" role="status">טוען…</p>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/schedule" element={onlyFor('/schedule', <Schedule />)} />
              <Route path="/schedule/:id" element={onlyFor('/schedule', <EventPage />)} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/cabin" element={onlyFor('/cabin', <CabinDetails />)} />
              <Route path="/personal-checklist" element={onlyFor('/personal-checklist', <PersonalChecklist />)} />
              <Route path="/rome-guide" element={onlyFor('/rome-guide', <RomeGuide />)} />
              <Route path="/odyssey" element={onlyFor('/odyssey', <OdysseyInfo />)} />
              <Route path="/itinerary" element={onlyFor('/itinerary', <Itinerary />)} />
              <Route path="/guides" element={onlyFor('/guides', <Guides />)} />
              <Route path="/guide/:id" element={onlyFor('/guide', <DestinationGuide />)} />
              <Route path="/cabin-checklist" element={onlyFor('/cabin-checklist', <CabinChecklist />)} />
              <Route path="/emergency" element={<Emergency />} />
              <Route path="/install" element={<Install />} />
              <Route path="/plan" element={onlyFor('/plan', <Plan />)} />
              <Route path="/tasks" element={onlyFor('/tasks', <Tasks />)} />
              <Route path="/polls" element={onlyFor('/polls', <Polls />)} />
              <Route path="/journal" element={onlyFor('/journal', <Journal />)} />
              <Route path="/route" element={onlyFor('/route', <RouteMap />)} />
              <Route path="/journal/book" element={onlyFor('/journal/book', <MemoryBook />)} />
              <Route path="/updates" element={<Updates />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/documents" element={onlyFor('/documents', <Documents />)} />
              <Route path="/travel" element={onlyFor('/travel', <Travel />)} />
              <Route path="/admin" element={<AdminHome />} />
              <Route path="/admin/families" element={<AdminFamilies />} />
              <Route path="/admin/announcements" element={<AdminAnnouncements />} />
              <Route path="/admin/helper" element={<AdminHelper />} />
              <Route path="/admin/errors" element={<AdminErrors />} />
              <Route path="/admin/readiness" element={<AdminReadiness />} />
              <Route path="/admin/trips" element={<AdminTrips />} />
              <Route path="/search" element={<Search />} />
              <Route path="/prepare" element={<PrepareOffline />} />
              <Route path="/print" element={<PrintBackup />} />
              <Route path="/shopping" element={onlyFor('/shopping', <ShoppingList />)} />
              <Route path="/trips" element={<MyTrips />} />
              <Route path="/join" element={<Join />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      {loggedIn && !hideSidebar && <HelperChat />}
    </>
  );
};

function App() {
  return (
    <Router>
      <AppLayout />
    </Router>
  );
}

export default App;
