import { Link } from 'react-router-dom';
import { BedDouble, CalendarDays, ClipboardList, ListChecks, Map as MapIcon, Vote } from 'lucide-react';
import { features } from './tripSchedule';
import { tabsFor } from './pageGroups';
import { pathAllowed } from './tripFeatures';

// קיצורי הדרך בדף הבית: אותה שורה לפני הטיול (Countdown.jsx), בימי הטיול מתחת למסך "היום"
// (Home.jsx) ובדף הבית של כל טיול אחר (TripHome.jsx). דף שהוא קבוצת לשוניות (pageGroups.js)
// מוביל ללשונית הראשונה שמותרת בטיול, וקבוצה בלי לשוניות בטיול הזה לא מוצגת
const LINKS = [
  { to: '/schedule', label: 'לו״ז', icon: CalendarDays },
  { to: '/plan', label: 'תוכנית הטיול', icon: ClipboardList },
  { group: 'prep', label: 'הכנות', icon: ListChecks },
  { to: '/polls', label: 'סקרים', icon: Vote },
  { group: 'route', label: 'המסלול', icon: MapIcon },
  { group: 'cabin', label: 'החדר', icon: BedDouble },
];

const QuickLinks = () => (
  <nav className="quick-links" aria-label="קיצורי דרך">
    {LINKS
      .map((l) => (l.group ? { ...l, to: tabsFor(l.group, features)[0]?.path } : l))
      // חלק שמנהל הטיול כיבה לא מוצג (tripFeatures.js)
      .filter((l) => l.to && pathAllowed(l.to, features))
      .map(({ to, label, icon: Icon }) => (
        <Link key={label} to={to} className="quick-link">
          <Icon size={22} strokeWidth={1.9} aria-hidden="true" />
          {label}
        </Link>
      ))}
  </nav>
);

export default QuickLinks;
