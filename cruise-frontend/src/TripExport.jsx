import { useState } from 'react';
import api, { errorMessage } from './api';
import { buildXlsx, fileName, XLSX_TYPE } from './xlsx';

// כפתור למנהלי הטיול: קובץ אקסל עם המשתתפים, המשפחות, הלו״ז והמשימות (routes/admin.js, /admin/export).
// הקובץ נבנה בדפדפן (xlsx.js), בלי שירות חיצוני
const TripExport = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.get('/admin/export');
      const blob = new Blob([buildXlsx(data.sheets)], { type: XLSX_TYPE });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName(data.trip?.name, data.trip?.start);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו להכין את הקובץ. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section">
      <h2 className="section__title">ייצוא לאקסל</h2>
      <p className="field__hint">קובץ עם ארבעה גיליונות: משתתפים, משפחות, לו״ז ומשימות. בלי טלפונים ומיילים.</p>
      <button type="button" className="btn btn--outline btn--sm" onClick={download} disabled={busy}>
        {busy ? 'מכין את הקובץ…' : '⬇️ להוריד קובץ אקסל של הטיול'}
      </button>
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </section>
  );
};

export default TripExport;
