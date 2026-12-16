import { useState } from 'react';
import api, { errorMessage } from './api';
import { useUser } from './session';
import InviteShare from './InviteShare';

// קישור ההזמנה של משפחה (בדף ניהול המשפחות): מי שנרשם או מצטרף איתו נכנס ישר למשפחה, בלי ניחוש לפי
// שם המשפחה. מוצג למנהל הטיול לכל משפחה, ולמנהל משפחה רק לשלו (השרת שולח inviteCode רק למי שמותר).
// קישור חדש מחליף את הקודם, והקודם מפסיק לעבוד
const FamilyInvite = ({ family, onCode }) => {
  const user = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trip = user?.trips?.find((t) => t.id === user.tripId);
  const code = family.inviteCode;

  const create = async () => {
    if (code && !window.confirm(`ליצור קישור חדש ל${family.label}? הקישור הקודם יפסיק לעבוד, ומי שכבר הצטרף נשאר.`)) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/admin/families/${family.key}/invite`);
      onCode(family.key, data.inviteCode);
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו ליצור קישור. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="family-invite">
      {code ? (
        <>
          <span className="family-invite__label">קישור הזמנה ל{family.label}:</span>
          <InviteShare code={code} name={trip ? `${trip.name} · ${family.label}` : family.label} start={trip?.start} end={trip?.end} />
          <button type="button" className="btn btn--ghost btn--sm" onClick={create} disabled={busy}>קישור חדש</button>
        </>
      ) : (
        <button type="button" className="btn btn--outline btn--sm" onClick={create} disabled={busy}>
          🔗 קישור הזמנה ל{family.label}
        </button>
      )}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </div>
  );
};

export default FamilyInvite;
