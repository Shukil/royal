import { NavLink } from 'react-router-dom';
import { features } from './tripSchedule';
import { PAGE_GROUPS, tabsFor } from './pageGroups';

// לשוניות בראש דף שמחברות בין דפים קרובים (pageGroups.js), למשל רשימת ימי ההפלגה והמפה.
// כשבטיול נשארת רק לשונית אחת, אין מה להציג
const PageTabs = ({ group }) => {
  const tabs = tabsFor(group, features);
  if (tabs.length < 2) return null;
  return (
    <nav className="page-tabs" aria-label={PAGE_GROUPS[group].title}>
      {tabs.map((t) => (
        <NavLink key={t.path} to={t.path} end className="page-tabs__tab">{t.label}</NavLink>
      ))}
    </nav>
  );
};

export default PageTabs;
