import { useEffect, useState } from 'react';
import api, { errorMessage } from './api';
import { daysInMonth, forgetBirthdays, joinBirthday, splitBirthday } from './birthdays';

// יום ההולדת בפרופיל: רק יום וחודש, בלי שנה (routes/birthdays.js)
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const pad = (n) => String(n).padStart(2, '0');

const BirthdaySetting = () => {
  const [value, setValue] = useState({ day: '', month: '' });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let alive = true;
    api.get('/birthdays/me')
      .then((res) => alive && setValue(splitBirthday(res.data.birthday)))
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const save = async (next) => {
    setValue(next);
    setSaved(false);
    // שומרים רק כשיש גם יום וגם חודש, או כששניהם ריקים
    if (Boolean(next.day) !== Boolean(next.month)) return;
    setError('');
    setSaving(true);
    try {
      await api.put('/birthdays/me', { birthday: joinBirthday(next.day, next.month) });
      forgetBirthdays();
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err, 'השמירה נכשלה. נסה שוב.'));
    } finally {
      setSaving(false);
    }
  };

  const days = daysInMonth(value.month || '01');
  const disabled = !loaded || saving;

  return (
    <section className="section">
      <h2 className="section__title">יום הולדת</h2>
      <p className="field__hint">
        אם יום ההולדת שלך יוצא באחד מימי הטיול, כולם יראו 🎂 באותו יום, כדי לחגוג יחד. נשמרים רק היום והחודש, בלי שנה.
      </p>
      <div className="birthday-setting">
        <label className="field">
          <span className="field__label">יום</span>
          <select
            className="input"
            value={value.day}
            disabled={disabled}
            onChange={(e) => save({ ...value, day: e.target.value })}
          >
            <option value="">—</option>
            {Array.from({ length: days }, (_, i) => pad(i + 1)).map((d) => <option key={d} value={d}>{Number(d)}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field__label">חודש</span>
          <select
            className="input"
            value={value.month}
            disabled={disabled}
            onChange={(e) => {
              const month = e.target.value;
              const day = value.day && Number(value.day) > daysInMonth(month || '01') ? '' : value.day;
              save({ day, month });
            }}
          >
            <option value="">—</option>
            {MONTHS.map((name, i) => <option key={name} value={pad(i + 1)}>{name}</option>)}
          </select>
        </label>
      </div>
      {(value.day || value.month) && (
        <button type="button" className="btn btn--sm btn--outline" disabled={disabled} onClick={() => save({ day: '', month: '' })}>
          מחיקת יום ההולדת
        </button>
      )}
      {saved && <p className="field__hint" role="status">✓ נשמר</p>}
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </section>
  );
};

export default BirthdaySetting;
