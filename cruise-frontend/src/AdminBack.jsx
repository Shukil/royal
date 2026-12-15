import { Link } from 'react-router-dom';
import { useUser } from './session';

// קישור חזרה לדף כלי הניהול, בראש כל אחד מדפי הניהול
const AdminBack = () => {
  const user = useUser();
  if (!user?.isAdmin) return null;
  return <Link to="/admin" className="admin-back">→ כל כלי הניהול</Link>;
};

export default AdminBack;
