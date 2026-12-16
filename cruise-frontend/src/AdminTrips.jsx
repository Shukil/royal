import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { errorMessage } from './api';
import { saveUser, useUser } from './session';
import { fullDate, shortDate, weekdayOf } from './tripSchedule';
import {
  KINDS, LIMITS, MAX_DAYS, MAX_EMERGENCY_LINES, TIME_FIELDS, blankLine, TZ_OPTIONS, dayCount, dayRole, formProblem, fromTrip, kindLabel, newForm, toPayload, withRange,
} from './tripEditor';
import WeatherPlacePicker from './WeatherPlacePicker';
import AdminBack from './AdminBack';
import { SECTIONS } from './tripFeatures';
import { scrollToTop } from './motion';

const ROLE_LABELS = { before: 'לפני ההפלגה', embark: 'עלייה לספינה', sea: 'יום בים', port: 'יום בנמל' };

const rangeLabel = (t) => (t.start ? `${fullDate(t.start)} עד ${fullDate(t.end)} · ${t.dayCount} ימים` : 'בלי ימים');

// ניהול הטיולים: פתיחה של טיול חדש (שם, סוג, תאריכים וימים) ועריכה של טיול קיים, בלי לגעת בקוד.
// כל מי שמחובר פותח טיול ונעשה מנהל הטיול. ברשימה מופיעים רק הטיולים שהוא מנהל (למנהל אתר כולם).
// את ההפלגה (הטיול שמסומן "מוצג באתר") עורכים רק מנהלי האתר, ובה אפשר לשנות טקסטים ושעות, אבל לא את
// התאריכים ואת הימים עצמם (השרת שומר על זה, routes/adminTrips.js ו-utils/tripInput.js).
// מ"הטיולים שלי" מגיעים לכאן עם ?new=1 (טיול חדש) או ?edit=<מזהה> (עריכת טיול)
const AdminTrips = () => {
  const user = useUser();
  const [trips, setTrips] = useState(null);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const siteAdmin = Boolean(user?.isSiteAdmin);

  const loadList = useCallback(() => api.get('/admin/trips')
    .then((res) => setTrips(res.data.trips))
    .catch(() => setErrors(['לא הצלחנו לטעון את הטיולים. צריך חיבור לאינטרנט.'])), []);

  const signedIn = Boolean(user);
  useEffect(() => {
    if (signedIn) loadList();
  }, [signedIn, loadList]);

  // כניסה מ"הטיולים שלי": פותחים ישר את הטופס (טיול חדש או עריכה)
  const wantNew = params.get('new') === '1';
  const wantEdit = params.get('edit') || '';
  useEffect(() => {
    if (!signedIn || (!wantNew && !wantEdit)) return;
    setParams({}, { replace: true });
    if (wantNew) {
      Promise.resolve().then(() => setForm(newForm()));
      return;
    }
    api.get(`/admin/trips/${wantEdit}`)
      .then((res) => setForm(fromTrip(res.data.trip)))
      .catch(() => setErrors(['לא הצלחנו לטעון את הטיול. אולי הוא לא בניהול שלך, או שאין חיבור לאינטרנט.']));
  }, [signedIn, wantNew, wantEdit, setParams]);

  // הצטרפות לטיול (רק למנהלי האתר). אחרי זה הטיול מופיע ב"הטיולים שלי" ובמתג שבתפריט
  const joinTrip = async (t) => {
    setErrors([]);
    setNotice('');
    setBusy(true);
    try {
      await api.post(`/admin/trips/${t.id}/join`);
      setNotice(`הצטרפת ל"${t.name}". אפשר לעבור אליו מהתפריט או מ"הטיולים שלי".`);
      await loadList();
      const me = await api.get('/auth/me').catch(() => null);
      if (me) saveUser(me.data.user);
    } catch (err) {
      setErrors([errorMessage(err, 'ההצטרפות נכשלה. נסה שוב.')]);
    } finally {
      setBusy(false);
    }
  };

  const startNew = () => {
    setErrors([]);
    setNotice('');
    setForm(newForm());
  };

  const startEdit = async (id) => {
    setErrors([]);
    setNotice('');
    setBusy(true);
    try {
      const res = await api.get(`/admin/trips/${id}`);
      setForm(fromTrip(res.data.trip));
    } catch {
      setErrors(['לא הצלחנו לטעון את הטיול. צריך חיבור לאינטרנט.']);
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    setErrors([]);
    setForm(null);
  };

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setDay = (i, patch) => setForm((f) => ({ ...f, days: f.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) }));
  const setRange = (start, end) => setForm((f) => withRange(f, start, end));
  // שינוי של אזור הזמן "לכל הטיול": כל הימים מקבלים אותו (ואחר כך אפשר לשנות יום מסוים)
  const setAllTz = (tz) => setForm((f) => ({ ...f, tz, days: f.days.map((d) => ({ ...d, tz })) }));
  // מספרי החירום של הטיול
  const setLine = (i, patch) => setForm((f) => ({ ...f, emergencyLines: f.emergencyLines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const addLine = () => setForm((f) => ({ ...f, emergencyLines: [...f.emergencyLines, blankLine()] }));
  const removeLine = (i) => setForm((f) => ({ ...f, emergencyLines: f.emergencyLines.filter((_, j) => j !== i) }));
  // חלק באתר שמופעל או כבוי בטיול (off: מה שכבוי)
  const setSection = (key, on) => setForm((f) => ({ ...f, off: on ? f.off.filter((k) => k !== key) : [...f.off, key] }));

  const save = async (e) => {
    e.preventDefault();
    const problem = formProblem(form);
    if (problem) {
      setErrors([problem]);
      return;
    }
    setErrors([]);
    setBusy(true);
    try {
      const body = toPayload(form);
      const res = form.id ? await api.put(`/admin/trips/${form.id}`, body) : await api.post('/admin/trips', body);
      const saved = res.data.trip;
      setNotice(form.id
        ? (saved.primary ? `השינויים ב"${saved.name}" נשמרו. הם יופיעו אצל כולם בפתיחה הבאה של האתר.` : `השינויים ב"${saved.name}" נשמרו.`)
        : `הטיול "${saved.name}" נפתח, ואת/ה מנהל/ת אותו. ב"הטיולים שלי" אפשר לעבור אליו ולשלוח את קוד ההזמנה למשתתפים.`);
      setForm(null);
      loadList();
      // טיול חדש מופיע מיד במתג הטיולים שבתפריט
      if (!form.id) {
        const me = await api.get('/auth/me').catch(() => null);
        if (me) saveUser(me.data.user);
      }
      scrollToTop();
    } catch (err) {
      const data = err?.response?.data;
      setErrors(data?.errors?.length ? data.errors : [data?.message || 'השמירה נכשלה. צריך חיבור לאינטרנט. נסה שוב.']);
    } finally {
      setBusy(false);
    }
  };

  const errorBox = errors.length > 0 && (
    <div className="alert alert--error" role="alert">
      {errors.length === 1 ? errors[0] : (
        <ul className="trip-admin__errors">{errors.map((m) => <li key={m}>{m}</li>)}</ul>
      )}
    </div>
  );

  if (form) {
    const locked = form.primary;
    const count = dayCount(form.start, form.end);
    return (
      <div className="page page--wide">
        <article className="card">
          <header className="card__header">
            <h1 className="card__title">{form.id ? `עריכת ${form.name || 'טיול'}` : 'טיול חדש'}</h1>
            <p className="card__lead">
              {form.id ? 'משנים מה שצריך ושומרים בסוף הדף.' : 'שם, סוג ותאריכים, ואחר כך מה קורה בכל יום. הימים נוצרים לפי התאריכים.'}
            </p>
          </header>
          <form className="card__body" onSubmit={save} noValidate>
            {locked && (
              <p className="alert alert--info">
                זה הטיול שמוצג עכשיו באתר, ושינוי כאן יופיע אצל כולם. אפשר לשנות שמות, טקסטים ושעות.
                התאריכים, אזורי הזמן והימים עצמם נעולים, כי הלו״ז, התוכניות והתזכורות שמורים לפיהם.
              </p>
            )}
            {errorBox}

            <section className="section">
              <div className="field">
                <label className="field__label" htmlFor="trip-name">שם הטיול</label>
                <input
                  id="trip-name"
                  className="input"
                  maxLength={LIMITS.name}
                  placeholder="למשל: טיול משפחות לצפון 2028"
                  value={form.name}
                  onChange={(e) => set({ name: e.target.value })}
                  required
                />
              </div>

              <fieldset className="field trip-admin__kinds" disabled={locked}>
                <legend className="field__label">סוג הטיול</legend>
                <div className="trip-admin__kind-row">
                  {KINDS.map((k) => (
                    <label key={k.value} className={`trip-admin__kind${form.kind === k.value ? ' is-on' : ''}`}>
                      <input type="radio" name="trip-kind" value={k.value} checked={form.kind === k.value} onChange={() => set({ kind: k.value })} />
                      <span aria-hidden="true">{k.emoji}</span> {k.label}
                    </label>
                  ))}
                </div>
                {locked && <span className="field__hint">אי אפשר לשנות את סוג הטיול שמוצג באתר.</span>}
              </fieldset>

              {form.kind === 'cruise' && (
                <div className="field">
                  <label className="field__label" htmlFor="trip-ship">שם הספינה</label>
                  <input id="trip-ship" className="input" maxLength={LIMITS.ship} value={form.ship} onChange={(e) => set({ ship: e.target.value })} />
                </div>
              )}

              {!locked && (
                <>
                  <div className="field-row">
                    <div className="field">
                      <label className="field__label" htmlFor="trip-start">היום הראשון</label>
                      <input id="trip-start" type="date" className="input" value={form.start} onChange={(e) => setRange(e.target.value, form.end && form.end >= e.target.value ? form.end : e.target.value)} />
                    </div>
                    <div className="field">
                      <label className="field__label" htmlFor="trip-end">היום האחרון</label>
                      <input id="trip-end" type="date" className="input" min={form.start || undefined} value={form.end} onChange={(e) => setRange(form.start, e.target.value)} />
                    </div>
                  </div>
                  {count > MAX_DAYS && <p className="field__hint">טיול יכול להיות עד {MAX_DAYS} ימים.</p>}
                  {form.id && <p className="field__hint">שינוי התאריכים מזיז את הימים לפי הסדר. כשמקצרים את הטיול, יורדים ימים מהסוף.</p>}
                  <div className="field">
                    <label className="field__label" htmlFor="trip-tz">אזור הזמן של הטיול</label>
                    <select id="trip-tz" className="input" value={form.tz} onChange={(e) => setAllTz(e.target.value)}>
                      {TZ_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                    <span className="field__hint">לפי השעון במקום עצמו. ביום שבו השעון משתנה (למשל במעבר בין מדינות) אפשר לשנות רק אותו, למטה.</span>
                  </div>
                </>
              )}
            </section>

            {form.days.length > 0 && (
              <section className="section">
                <h2 className="section__title">הימים ({form.days.length})</h2>
                {form.kind === 'cruise' && !locked && (
                  <p className="field__hint">בהפלגה מסמנים את יום העלייה לספינה ואת הימים בים. אחרי יום העלייה כל יום אחר הוא יום בנמל, עם שעות הגעה, הפלגה וחזרה לספינה.</p>
                )}
                <ol className="trip-admin__days">
                  {form.days.map((d, i) => {
                    const role = dayRole(form, i);
                    const times = TIME_FIELDS[role] || [];
                    const id = (key) => `day-${d.key}-${key}`;
                    return (
                      <li key={d.key} className="trip-admin__day">
                        <div className="trip-admin__day-head">
                          <strong>יום {i + 1} · {weekdayOf(d.date)} {shortDate(d.date)}</strong>
                          {form.kind === 'cruise' && <span className="plan-badge">{ROLE_LABELS[role]}</span>}
                        </div>

                        {form.kind === 'cruise' && !locked && (
                          <div className="field">
                            <label className="field__label" htmlFor={id('type')}>סוג היום</label>
                            <select id={id('type')} className="input input--compact" value={d.type} onChange={(e) => setDay(i, { type: e.target.value })}>
                              <option value="land">יום רגיל (לפני ההפלגה, או יום בנמל)</option>
                              <option value="embark">עלייה לספינה</option>
                              <option value="sea">יום בים</option>
                            </select>
                          </div>
                        )}

                        <div className="trip-admin__day-grid">
                          <div className="field">
                            <label className="field__label" htmlFor={id('place')}>מקום</label>
                            <input id={id('place')} className="input input--compact" maxLength={LIMITS.place} placeholder="למשל: צפת" value={d.place} onChange={(e) => setDay(i, { place: e.target.value })} />
                          </div>
                          <div className="field trip-admin__emoji">
                            <label className="field__label" htmlFor={id('emoji')}>אימוג׳י</label>
                            <input id={id('emoji')} className="input input--compact" maxLength={LIMITS.emoji} placeholder="🏔️" value={d.emoji} onChange={(e) => setDay(i, { emoji: e.target.value })} />
                          </div>
                        </div>
                        <WeatherPlacePicker id={id('weather')} day={d} onChange={(patch) => setDay(i, patch)} />
                        <div className="field">
                          <label className="field__label" htmlFor={id('kicker')}>כותרת קצרה</label>
                          <input id={id('kicker')} className="input input--compact" maxLength={LIMITS.kicker} placeholder="למשל: יום טיול בסמטאות" value={d.kicker} onChange={(e) => setDay(i, { kicker: e.target.value })} />
                        </div>

                        {times.length > 0 && (
                          <div className="trip-admin__times">
                            {times.map(([key, label]) => (
                              <div key={key} className="field">
                                <label className="field__label" htmlFor={id(key)}>{label}</label>
                                <input id={id(key)} type="time" className="input input--compact" value={d[key]} onChange={(e) => setDay(i, { [key]: e.target.value })} />
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="field">
                          <label className="field__label" htmlFor={id('note')}>הערה</label>
                          <textarea id={id('note')} className="input textarea" rows={2} maxLength={LIMITS.note} value={d.note} onChange={(e) => setDay(i, { note: e.target.value })} />
                        </div>

                        {locked ? (
                          <p className="field__hint">אזור זמן: UTC{d.tz}</p>
                        ) : (
                          <div className="field">
                            <label className="field__label" htmlFor={id('tz')}>אזור הזמן ביום הזה</label>
                            <select id={id('tz')} className="input input--compact" value={d.tz} onChange={(e) => setDay(i, { tz: e.target.value })}>
                              {TZ_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            <section className="section">
              <h2 className="section__title">מה יש באתר של הטיול</h2>
              <p className="field__hint">
                מה שמסומן מופיע בתפריט, בסרגל התחתון ובקיצורי הדרך. מורידים סימון מחלק שלא צריך בטיול הזה, למשל יומן או קניות.
              </p>
              <ul className="trip-sections">
                {SECTIONS.map((x) => (
                  <li key={x.key}>
                    <label className="trip-sections__item">
                      <input type="checkbox" checked={!form.off.includes(x.key)} onChange={(e) => setSection(x.key, e.target.checked)} /> {x.label}
                    </label>
                  </li>
                ))}
              </ul>
            </section>

            <section className="section">
              <h2 className="section__title">מספרי חירום וטלפונים חשובים</h2>
              <p className="field__hint">
                {locked
                  ? 'בהפלגה שלנו מספרי החירום והנציגויות כבר כתובים בדף החירום. מה שתוסיפו כאן יופיע בנוסף אליהם.'
                  : 'מופיעים בדף החירום ובצ׳אט של הטיול, ליד מספרי החירום הכלליים. למשל: משטרה מקומית, שגרירות, המדריך או המלון.'}
              </p>
              {form.emergencyLines.length > 0 && (
                <ul className="trip-admin__lines">
                  {form.emergencyLines.map((l, i) => {
                    const id = (key) => `line-${l.key}-${key}`;
                    return (
                      <li key={l.key} className="trip-admin__line">
                        <div className="field">
                          <label className="field__label" htmlFor={id('label')}>למה המספר</label>
                          <input id={id('label')} className="input" maxLength={LIMITS.emergencyLabel} value={l.label} placeholder="למשל: משטרה" onChange={(e) => setLine(i, { label: e.target.value })} />
                        </div>
                        <div className="field">
                          <label className="field__label" htmlFor={id('number')}>מספר</label>
                          <input id={id('number')} className="input" dir="ltr" inputMode="tel" maxLength={LIMITS.emergencyNumber} value={l.number} placeholder="+30 210 000 0000" onChange={(e) => setLine(i, { number: e.target.value })} />
                        </div>
                        <label className="trip-admin__check">
                          <input type="checkbox" checked={l.whatsapp} onChange={(e) => setLine(i, { whatsapp: e.target.checked })} /> ווטסאפ בלבד
                        </label>
                        <button type="button" className="btn btn--sm btn--ghost" onClick={() => removeLine(i)} aria-label={`הסרת ${l.label || 'המספר'}`}>הסרה</button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {form.emergencyLines.length < MAX_EMERGENCY_LINES && (
                <button type="button" className="btn btn--sm btn--outline" onClick={addLine}>+ מספר</button>
              )}
              <div className="field">
                <label className="field__label" htmlFor="trip-emergency-note">הערה לחירום (לא חובה)</label>
                <textarea id="trip-emergency-note" className="input textarea" rows={2} maxLength={LIMITS.emergencyNote} value={form.emergencyNote} onChange={(e) => set({ emergencyNote: e.target.value })} />
              </div>
            </section>

            {errorBox}
            <div className="trip-admin__actions">
              <button type="submit" className="btn btn--gold" disabled={busy}>
                {busy ? 'שומר…' : form.id ? 'שמירת השינויים' : 'יצירת הטיול'}
              </button>
              <button type="button" className="btn btn--ghost" onClick={cancel} disabled={busy}>ביטול</button>
            </div>
          </form>
        </article>
      </div>
    );
  }

  return (
    <div className="page">
      {user?.isAdmin ? <AdminBack /> : <Link to="/trips" className="admin-back">→ הטיולים שלי</Link>}
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">{siteAdmin ? 'טיולים' : 'הטיולים שאני מנהל/ת'}</h1>
          <p className="card__lead">
            פתיחה של טיול חדש ועריכה של טיול שאת/ה מנהל/ת: הימים, הערים, השעות ומספרי החירום.
            מי שפותח טיול הוא מנהל הטיול, ומזמין אליו משתתפים עם קוד ההזמנה שב״הטיולים שלי״.
          </p>
        </header>
        <div className="card__body">
          {errorBox}
          {notice && <p className="alert alert--success" role="status">{notice}</p>}

          <button type="button" className="btn btn--gold btn--block" onClick={startNew} disabled={busy}>＋ פתיחת טיול חדש</button>

          <section className="section">
            {trips === null && !errors.length && <p className="field__hint">טוען…</p>}
            {trips?.length === 0 && <p className="field__hint">עוד אין טיול שאת/ה מנהל/ת. אפשר לפתוח אחד בכפתור למעלה.</p>}
            {trips?.length > 0 && (
              <ul className="tasks">
                {trips.map((t) => (
                  <li key={t.id} className="task">
                    <div className="task__label">
                      <span className="task__text">
                        {KINDS.find((k) => k.value === t.kind)?.emoji} {t.name}
                        {t.primary && <span className="plan-badge plan-badge--ok">מוצג באתר</span>}
                      </span>
                      <span className="task__meta">
                        <span>{kindLabel(t.kind)}{t.ship ? ` · ${t.ship}` : ''}</span>
                        <span>{rangeLabel(t)}</span>
                      </span>
                    </div>
                    {/* מנהל האתר יכול להצטרף לטיול כדי לראות אותו מבפנים ולמנות לו מנהלים */}
                    {siteAdmin && t.joined === false && (
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => joinTrip(t)} disabled={busy}>להצטרף</button>
                    )}
                    {t.editable !== false && (
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => startEdit(t.id)} disabled={busy}>עריכה</button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </article>
    </div>
  );
};

export default AdminTrips;
