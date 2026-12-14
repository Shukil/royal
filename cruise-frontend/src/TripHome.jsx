import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ClipboardList, ListChecks, ShoppingBag, Vote } from 'lucide-react';
import { at, findTripDay, useTripClock } from './tripDays';
import TripNumbers from './TripNumbers';
import { dateRangeLabel, features, firstDay, lastDay, trip } from './tripSchedule';
import { KIND_LABELS } from './tripFeatures';

const Today = lazy(() => import('./Today'));

const DAY = 24 * 60 * 60 * 1000;

const LINKS = [
  { to: '/plan', label: 'תוכנית הטיול', icon: ClipboardList },
  { to: '/tasks', label: 'משימות', icon: ListChecks },
  { to: '/polls', label: 'סקרים', icon: Vote },
  { to: '/journal', label: 'יומן זיכרונות', icon: Camera },
  { to: '/shopping', label: 'מזכרות וקניות', icon: ShoppingBag },
];

// "עוד 12 ימים" עד היום הראשון של הטיול
const daysLeftText = (n) => (n === 1 ? 'מחר' : n === 2 ? 'עוד יומיים' : `עוד ${n} ימים`);

// דף הבית של כל טיול שאינו ההפלגה שלנו (tripFeatures.js). דף הבית של ההפלגה מספר עליה,
// על הספינה ועל היעדים שלה, ולכן בטיול אחר מוצג כאן במקומו: שם הטיול והתאריכים,
// מסך "היום" בימי הטיול, ספירה לאחור לפניו, וקיצורי דרך לדפים שעובדים בכל טיול
const TripHome = () => {
  const { now, preview } = useTripClock();
  const today = findTripDay(now);
  const start = at(firstDay, '00:00');
  const daysLeft = Math.ceil((start - now) / DAY);
  const ended = !today && now >= start;

  return (
    <div className="page">
      {today ? (
        <Suspense fallback={<p className="empty" role="status">טוען…</p>}>
          <Today day={today.day} next={today.next} now={now} preview={preview} />
        </Suspense>
      ) : (
        <article className="card">
          <header className="card__header">
            <h1 className="card__title">{trip.name}</h1>
            <p className="card__lead">
              {KIND_LABELS[features.kind]} · <span dir="ltr">{dateRangeLabel(firstDay.date, lastDay.date)}.{lastDay.date.slice(0, 4)}</span>
              {' · '}
              {ended ? 'הטיול הסתיים, והיומן וספר הזיכרונות נשארים כאן.' : `${daysLeftText(daysLeft)} לטיול.`}
            </p>
          </header>
          {ended && (
            <div className="card__body">
              <TripNumbers />
              <Link to="/journal/book">לספר הזיכרונות ←</Link>
            </div>
          )}
        </article>
      )}

      <nav className="quick-links" aria-label="קיצורי דרך">
        {LINKS.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="quick-link">
            <Icon size={22} strokeWidth={1.9} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
};

export default TripHome;
