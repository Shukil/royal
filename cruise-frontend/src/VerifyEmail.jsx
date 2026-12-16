import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthShell from './AuthShell';
import api, { errorMessage } from './api';
import { getToken, saveUser } from './session';

// בקשה אחת לכל קישור, גם כשהדף נטען פעמיים (במצב פיתוח React מריץ את ה-effect פעמיים,
// והקישור עובד רק פעם אחת)
const pending = new Map();
const verify = (token) => {
  if (!pending.has(token)) pending.set(token, api.post('/auth/verify-email', { token }));
  return pending.get(token);
};

// הדף שהקישור במייל האימות פותח. עובד גם בלי להתחבר
const VerifyEmail = () => {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState({ status: token ? 'loading' : 'error', message: token ? '' : 'חסר קוד בקישור.' });

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    verify(token)
      .then((res) => {
        if (!active) return;
        setState({ status: 'done', message: res.data.message });
        // מי שמחובר במכשיר הזה: הפרופיל מתעדכן בלי להתחבר מחדש
        if (getToken()) api.get('/auth/me').then((me) => saveUser(me.data.user)).catch(() => {});
      })
      .catch((err) => {
        if (active) setState({ status: 'error', message: errorMessage(err, 'האימות נכשל. צריך חיבור לאינטרנט.') });
      });
    return () => {
      active = false;
    };
  }, [token]);

  const next = getToken() ? { to: '/', label: 'לדף הבית' } : { to: '/login', label: 'להתחברות' };

  return (
    <AuthShell>
      <div className="card__body">
        <h1 className="auth__title">אימות המייל</h1>
        {state.status === 'loading' && <p role="status">בודקים את הקישור…</p>}
        {state.status === 'done' && <p className="alert alert--success" role="status">{state.message}</p>}
        {state.status === 'error' && <p className="alert alert--error" role="alert">{state.message}</p>}
        {state.status !== 'loading' && <Link to={next.to} className="btn btn--primary btn--block">{next.label}</Link>}
      </div>
    </AuthShell>
  );
};

export default VerifyEmail;
