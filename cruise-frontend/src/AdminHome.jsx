import { Link, Navigate } from 'react-router-dom';
import { adminPagesFor } from './adminPages';
import { useUser } from './session';

// כל כלי הניהול בדף אחד, במקום שבעה פריטים בתפריט. רק למנהלים
const AdminHome = () => {
  const user = useUser();
  if (user && !user.isAdmin) return <Navigate to="/" replace />;
  const pages = adminPagesFor(user);

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">ניהול</h1>
          <p className="card__lead">כל כלי הניהול של הטיול במקום אחד.</p>
        </header>
        <div className="card__body">
          {!user && <p className="field__hint">טוען…</p>}
          <nav className="admin-home" aria-label="כלי הניהול">
            {pages.map(({ path, label, hint, icon: Icon }) => (
              <Link key={path} to={path} className="admin-home__tile">
                <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
              </Link>
            ))}
          </nav>
        </div>
      </article>
    </div>
  );
};

export default AdminHome;
