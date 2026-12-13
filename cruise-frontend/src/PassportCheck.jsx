import { useEffect, useState } from 'react';
import api, { errorMessage } from './api';
import { passportMessage } from './passportText';

// בדיקת תוקף הדרכון, בראש הצ'ק ליסט האישי: רק החודש והשנה שבהם הדרכון פג, בלי מספר דרכון.
// השרת (routes/passport.js) אומר אם זה מספיק לטיול הנוכחי. בטיול בארץ לא מוצג כלום
const PassportCheck = () => {
  const [data, setData] = useState(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get('/passport')
      .then((res) => {
        if (!alive) return;
        setData(res.data);
        setValue(res.data.expiry || '');
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!data?.needed) return null;

  const save = async (expiry) => {
    setValue(expiry);
    setError('');
    setSaving(true);
    try {
      const res = await api.put('/passport', { expiry });
      setData(res.data);
    } catch (err) {
      setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
    } finally {
      setSaving(false);
    }
  };

  const message = passportMessage(data);

  return (
    <section className="section passport-check">
      <h2 className="section__title">תוקף הדרכון</h2>
      {message && (
        <p className={message.tone === 'warn' ? 'alert alert--error' : message.tone === 'ok' ? 'alert alert--success' : 'field__hint'} role="status">
          {message.tone === 'warn' ? '⚠️ ' : message.tone === 'ok' ? '✓ ' : ''}{message.text}
        </p>
      )}
      <div className="field">
        <label className="field__label" htmlFor="passport-expiry">החודש שבו הדרכון פג</label>
        <input
          id="passport-expiry"
          className="input"
          type="month"
          dir="ltr"
          min="2020-01"
          max="2100-12"
          value={value}
          disabled={saving}
          onChange={(e) => save(e.target.value)}
        />
        <span className="field__hint">רשום בדרכון ליד &quot;תאריך פקיעה&quot;. נשמר רק החודש והשנה, ורק המנהלים רואים אם צריך לחדש.</span>
      </div>
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </section>
  );
};

export default PassportCheck;
