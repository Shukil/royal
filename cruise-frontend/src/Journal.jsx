import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { API_BASE, errorMessage } from './api';
import { getToken, useUser } from './session';
import { at, findTripDay, tripDays } from './tripDays';
import TripNumbers from './TripNumbers';
import { dayLabel } from './planChecks';
import { photoOfDay, votesText } from './memoryBook';
import Flag from './Flag';
import { packUpload, photosText, prepareImage } from './journalImage';
import { listQueued, queueUpload, removeQueued } from './journalQueue';

// יומן זיכרונות: תמונות ושורה אחת לכל יום של הטיול, עם תיוג של מי שמופיע בתמונה.
// התמונות נשמרות ב-Google Drive של היומן (routes/journal.js). לפני ההעלאה הטלפון מקטין כל תמונה,
// וזה גם מוחק ממנה את המיקום (journalImage.js). בלי אינטרנט התמונות מחכות בטלפון ועולות אחר כך (journalQueue.js)
const MAX_CAPTION = 200;
const MAX_NOTE = 280;

const DRIVE_RESULT = {
  connected: { kind: 'success', text: 'היומן מחובר ל-Google Drive. אפשר להעלות תמונות.' },
  failed: { kind: 'error', text: 'החיבור ל-Google Drive לא הצליח. אפשר לנסות שוב.' },
  cancelled: { kind: 'error', text: 'החיבור ל-Google Drive בוטל.' },
};

const src = (path) => `${API_BASE}${path}`;
const dayOf = (date) => tripDays.find((d) => d.date === date);
const placeOf = (d) => (d ? <>{d.country ? <Flag code={d.country} fallback={d.emoji} /> : d.emoji} {d.place}</> : null);
// הטיול נגמר: מראים בראש היומן את "הטיול במספרים"
const tripOver = () => Date.now() > at(tripDays.at(-1), '23:59');

const defaultDate = () => findTripDay(Date.now())?.day.date || tripDays[0].date;

// בחירת אנשים לתיוג: כפתורים שנלחצים ונשארים מסומנים
const PeoplePicker = ({ people, value, onChange, label }) => (
  <fieldset className="journal-people">
    <legend className="field__label">{label}</legend>
    <div className="journal-people__list">
      {people.map((p) => {
        const on = value.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            className={`journal-chip${on ? ' journal-chip--on' : ''}`}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((id) => id !== p.id) : [...value, p.id])}
          >
            {on ? '✓ ' : ''}{p.name}
          </button>
        );
      })}
    </div>
  </fieldset>
);

// תמונה בגודל מלא, עם הכיתוב, מי מופיע בה, ועריכה למי שהעלה אותה
const PhotoViewer = ({ photo, people, onClose, onChange, onRemove, onVotes }) => {
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(photo.caption);
  const [tags, setTags] = useState(photo.tags.map((t) => t.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef(null);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal?.();
    return () => el?.close?.();
  }, []);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, 'הפעולה לא הצליחה. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const { data } = await api.put(`/journal/photos/${photo.id}`, { caption, tags });
      onChange(data.photo);
      setEditing(false);
    });
  };
  // "תמונת היום": בחירה אחת לכל יום. השרת מחזיר את כל התמונות של היום, כי גם הבחירה הקודמת זזה
  const vote = () => run(async () => {
    const { data } = await api.put(`/journal/photos/${photo.id}/vote`, { vote: !photo.myVote });
    onVotes(data.photos);
  });
  const remove = () => window.confirm('למחוק את התמונה מהיומן וגם מ-Google Drive?')
    && run(async () => {
      await api.delete(`/journal/photos/${photo.id}`);
      onRemove(photo.id);
    });

  return (
    <dialog ref={dialog} className="journal-viewer" onClose={onClose} aria-label="תמונה מהיומן">
      <div className="journal-viewer__frame">
        <img src={src(photo.full)} alt={photo.caption || `תמונה של ${photo.by.name}`} />
      </div>
      <div className="journal-viewer__info">
        {photo.caption && <p className="journal-viewer__caption">{photo.caption}</p>}
        <p className="journal-viewer__meta">
          צילם/ה: {photo.by.name} · {dayLabel(dayOf(photo.date))}
        </p>
        {photo.tags.length > 0 && <p className="journal-viewer__tags">בתמונה: {photo.tags.map((t) => t.name).join(', ')}</p>}
        {!editing && (
          <div className="journal-vote">
            <button
              type="button"
              className={`btn btn--sm ${photo.myVote ? 'btn--primary' : 'btn--outline'}`}
              aria-pressed={photo.myVote}
              onClick={vote}
              disabled={busy}
            >
              ⭐ {photo.myVote ? 'בחרת בה לתמונת היום' : 'לבחור לתמונת היום'}
            </button>
            {photo.votes > 0 && <span className="field__hint">{votesText(photo.votes)}</span>}
          </div>
        )}
        {editing ? (
          <form className="journal-edit" onSubmit={save}>
            <label className="field">
              <span className="field__label">כיתוב</span>
              <input className="input" value={caption} maxLength={MAX_CAPTION} onChange={(e) => setCaption(e.target.value)} />
            </label>
            <PeoplePicker people={people} value={tags} onChange={setTags} label="מי בתמונה" />
            <div className="item-actions">
              <button type="submit" className="btn btn--gold btn--sm" disabled={busy}>שמירה</button>
              <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing(false)} disabled={busy}>ביטול</button>
            </div>
          </form>
        ) : (
          <div className="item-actions">
            <a className="btn btn--outline btn--sm" href={src(photo.full)} target="_blank" rel="noreferrer">לפתוח בגודל מלא</a>
            {photo.canEdit && <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing(true)}>עריכה ותיוג</button>}
            {photo.canEdit && <button type="button" className="btn btn--outline btn--sm" onClick={remove} disabled={busy}>מחיקה</button>}
            <button type="button" className="btn btn--gold btn--sm" onClick={() => dialog.current?.close()}>סגירה</button>
          </div>
        )}
        {error && <p className="alert alert--error" role="alert">{error}</p>}
      </div>
    </dialog>
  );
};

// השורה שלי ליום, והשורות של כולם
const DayNotes = ({ date, notes, me, onNotes }) => {
  const mine = notes.find((n) => n.user === me)?.text || '';
  const [text, setText] = useState(mine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const others = notes.filter((n) => n.user !== me);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.put(`/journal/notes/${date}`, { text });
      onNotes(data.notes);
    } catch (err) {
      setError(errorMessage(err, 'לא הצלחנו לשמור. צריך חיבור לאינטרנט.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="journal-notes" aria-label="השורה של היום">
      <h2 className="journal-section-title">השורה של היום</h2>
      {others.length > 0 && (
        <ul className="journal-notes__list">
          {others.map((n) => <li key={n.user}><strong>{n.name}:</strong> {n.text}</li>)}
        </ul>
      )}
      <form className="journal-notes__form" onSubmit={save}>
        <label className="field">
          <span className="field__label">משפט אחד שלך על היום (לא חובה)</span>
          <textarea className="input" rows={2} value={text} maxLength={MAX_NOTE} onChange={(e) => setText(e.target.value)} placeholder="למשל: השקיעה באויה הייתה שווה את כל הדחיפות" />
        </label>
        <button type="submit" className="btn btn--outline btn--sm" disabled={busy || text.trim() === mine}>שמירה</button>
      </form>
      {error && <p className="alert alert--error" role="alert">{error}</p>}
    </section>
  );
};

const Journal = () => {
  const user = useUser();
  const me = user ? String(user.id) : null;
  const [params, setParams] = useSearchParams();
  const [driveResult] = useState(() => DRIVE_RESULT[params.get('drive')] || null);
  const [info, setInfo] = useState(null);
  const [infoError, setInfoError] = useState('');
  const [date, setDate] = useState(() => (dayOf(params.get('day')) ? params.get('day') : defaultDate()));
  const [person, setPerson] = useState('');
  const [over] = useState(tripOver);
  const [view, setView] = useState({ key: null, photos: [], notes: [], error: '' });
  const [open, setOpen] = useState(null);
  const [caption, setCaption] = useState('');
  const [tags, setTags] = useState([]);
  const [progress, setProgress] = useState(null); // { done, total }
  const [queued, setQueued] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const draining = useRef(false);
  const fileInput = useRef(null);
  const key = person ? `person:${person}` : `day:${date}`;

  // מורידים את ?drive= מהכתובת אחרי שההודעה נקראה
  useEffect(() => {
    if (params.get('drive')) setParams({}, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    if (!getToken()) return undefined;
    let alive = true;
    api.get('/journal/info')
      .then(({ data }) => alive && setInfo(data))
      .catch((err) => alive && setInfoError(errorMessage(err, 'לא הצלחנו לטעון את היומן. צריך חיבור לאינטרנט.')));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!getToken()) return undefined;
    let alive = true;
    const request = person ? api.get(`/journal/person/${person}`) : api.get(`/journal/day/${date}`);
    request
      .then(({ data }) => alive && setView({ key, photos: data.photos, notes: data.notes || [], error: '' }))
      .catch((err) => alive && setView({ key, photos: [], notes: [], error: errorMessage(err, 'לא הצלחנו לטעון את התמונות. צריך חיבור לאינטרנט.') }));
    return () => {
      alive = false;
    };
  }, [key, date, person]);

  const addPhoto = useCallback((photo) => {
    setInfo((i) => (i ? { ...i, counts: { ...i.counts, [photo.date]: (i.counts[photo.date] || 0) + 1 } } : i));
    setView((v) => {
      const fits = v.key === `day:${photo.date}` || (v.key?.startsWith('person:') && photo.tags.some((t) => `person:${t.id}` === v.key));
      return fits ? { ...v, photos: [...v.photos, photo] } : v;
    });
  }, []);

  // מעלה את מה שמחכה בטלפון, אחת אחרי השנייה. כשאין חיבור (או ש-Drive לא עונה) עוצרים, והתמונות נשארות לפעם הבאה
  const drain = useCallback(async () => {
    if (!me || draining.current) return;
    draining.current = true;
    try {
      const items = await listQueued(me);
      setQueued(items.length);
      for (const item of items) {
        const { body, thumbBytes } = packUpload(item);
        try {
          const { data } = await api.post('/journal/photos', body, {
            params: { date: item.date, caption: item.caption, tags: item.tags.join(','), thumbBytes },
            headers: { 'Content-Type': 'image/jpeg' },
          });
          addPhoto(data.photo);
        } catch (err) {
          const status = err?.response?.status;
          if (!status || status >= 500) {
            setUploadError(errorMessage(err, 'אין חיבור לאינטרנט. התמונות שמורות בטלפון ויעלו כשהחיבור יחזור.'));
            break;
          }
          setUploadError(`תמונה אחת לא עלתה: ${errorMessage(err, 'השרת לא קיבל אותה')}`);
        }
        await removeQueued(item.id);
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
        setQueued((n) => Math.max(0, n - 1));
      }
    } catch {
      // בלי IndexedDB (למשל גלישה פרטית) אין תור, וההעלאה פשוט לא נשמרת לאחר כך
    } finally {
      draining.current = false;
      setProgress(null);
    }
  }, [me, addPhoto]);

  useEffect(() => {
    if (!info?.connected) return undefined;
    // מתחילים אחרי הציור, ולא באמצע ה-effect
    const start = setTimeout(drain, 0);
    window.addEventListener('online', drain);
    return () => {
      clearTimeout(start);
      window.removeEventListener('online', drain);
    };
  }, [info?.connected, drain]);

  if (!getToken()) {
    return (
      <div className="page">
        <article className="card">
          <div className="card__body"><p className="empty"><Link to="/login">התחבר</Link> כדי לראות את יומן הזיכרונות.</p></div>
        </article>
      </div>
    );
  }

  const pickFiles = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    setUploadError('');
    setProgress({ done: 0, total: files.length });
    let failed = 0;
    for (const file of files) {
      try {
        const { full, thumb } = await prepareImage(file);
        await queueUpload(me, { date, caption: caption.trim(), tags, full, thumb });
      } catch {
        failed += 1;
      }
    }
    if (failed) setUploadError(`${photosText(failed)} לא נפתחו בטלפון. אפשר לנסות לשמור אותן קודם כ-JPEG.`);
    setCaption('');
    setTags([]);
    await drain();
  };

  const connect = async () => {
    setConnecting(true);
    try {
      const { data } = await api.get('/journal/drive/connect');
      window.location.assign(data.url);
    } catch (err) {
      setInfoError(errorMessage(err, 'לא הצלחנו להתחיל את החיבור. צריך חיבור לאינטרנט.'));
      setConnecting(false);
    }
  };

  const replace = (photo) => {
    setView((v) => ({ ...v, photos: v.photos.map((p) => (p.id === photo.id ? photo : p)) }));
    setOpen(photo);
  };
  const updateVotes = (photos) => {
    const byId = new Map(photos.map((p) => [p.id, p]));
    setView((v) => ({ ...v, photos: v.photos.map((p) => byId.get(p.id) || p) }));
    setOpen((o) => (o && byId.get(o.id)) || o);
  };
  const removePhoto = (id) => {
    const gone = view.photos.find((p) => p.id === id);
    setView((v) => ({ ...v, photos: v.photos.filter((p) => p.id !== id) }));
    if (gone) setInfo((i) => ({ ...i, counts: { ...i.counts, [gone.date]: Math.max(0, (i.counts[gone.date] || 1) - 1) } }));
    setOpen(null);
  };

  const loading = view.key !== key;
  const best = photoOfDay(view.photos);
  const people = info?.people || [];
  const personName = people.find((p) => p.id === person)?.name;
  const selected = dayOf(date);

  return (
    <div className="page">
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">יומן זיכרונות</h1>
          <p className="card__lead">
            התמונות והרגעים של כולנו, לפי ימי הטיול. אפשר להעלות כמה תמונות שרוצים ולסמן מי מופיע בכל תמונה.
            התמונות נשמרות ב-Google Drive של היומן באיכות גבוהה, בלי המיקום שבו צולמו.
          </p>
          <p className="card__lead">
            <Link to="/journal/book">ספר זיכרונות להדפסה</Link>: כל הימים, התמונות והשורות בקובץ אחד, להדפסה או לשמירה כ-PDF.
          </p>
        </header>

        <div className="card__body journal">
          {over && <TripNumbers />}
          {driveResult && <p className={`alert alert--${driveResult.kind}`} role="status">{driveResult.text}</p>}
          {infoError && <p className="alert alert--error" role="alert">{infoError}</p>}

          {info && !info.connected && (
            <div className="journal-setup">
              {info.canConnect ? (
                info.configured ? (
                  <>
                    <p>כדי שאפשר יהיה להעלות תמונות, צריך לחבר את היומן ל-Google Drive שלך פעם אחת. האתר יקבל גישה רק לתיקייה שהוא עצמו יוצר, ולא לשאר הקבצים שלך.</p>
                    <button type="button" className="btn btn--gold" onClick={connect} disabled={connecting}>לחבר את Google Drive</button>
                  </>
                ) : (
                  <p>כדי לחבר את היומן ל-Google Drive, צריך קודם להוסיף בשרת ב-Render את GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET. ההסבר המלא נמצא ב-README של האתר.</p>
                )
              ) : (
                <p>היומן עוד לא מחובר למקום שמירת התמונות. ברגע שהמנהלים יחברו אותו, אפשר יהיה להעלות תמונות. בינתיים אפשר לכתוב את השורה של היום.</p>
              )}
            </div>
          )}

          <div className="journal-filter">
            <label className="field">
              <span className="field__label">להציג</span>
              <select className="input" value={person} onChange={(e) => setPerson(e.target.value)}>
                <option value="">לפי ימים</option>
                {people.map((p) => <option key={p.id} value={p.id}>כל התמונות של {p.name}</option>)}
              </select>
            </label>
          </div>

          {!person && (
            <div className="plan-days" role="tablist" aria-label="ימי הטיול">
              {tripDays.map((d) => {
                const n = info?.counts?.[d.date] || 0;
                return (
                  <button
                    key={d.date}
                    type="button"
                    role="tab"
                    aria-selected={d.date === date}
                    className="plan-day"
                    onClick={() => setDate(d.date)}
                  >
                    <span className="plan-day__date">{dayLabel(d)}</span>
                    <span className="plan-day__place">{placeOf(d)}</span>
                    <span className="plan-day__meta">{n ? photosText(n) : 'אין עדיין'}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!person && info?.connected && (
            <section className="journal-upload" aria-label="העלאת תמונות">
              <h2 className="journal-section-title">להוסיף תמונות ל{selected?.place} ({dayLabel(selected)})</h2>
              <PeoplePicker people={people} value={tags} onChange={setTags} label="מי בתמונות? (לא חובה, ואפשר לשנות אחר כך לכל תמונה)" />
              <label className="field">
                <span className="field__label">כיתוב (לא חובה)</span>
                <input className="input" value={caption} maxLength={MAX_CAPTION} onChange={(e) => setCaption(e.target.value)} placeholder="למשל: ארוחת ערב בנמל" />
              </label>
              <input ref={fileInput} type="file" accept="image/*" multiple onChange={pickFiles} hidden />
              <button type="button" className="btn btn--gold journal-upload__pick" onClick={() => fileInput.current?.click()} disabled={Boolean(progress)}>
                📷 לבחור תמונות
              </button>
              {progress && <p className="field__hint" role="status">מעלה {progress.done} מתוך {progress.total}…</p>}
              {!progress && queued > 0 && <p className="field__hint" role="status">{photosText(queued)} שמורות בטלפון ויעלו כשיהיה חיבור.</p>}
              {uploadError && <p className="alert alert--error" role="alert">{uploadError}</p>}
            </section>
          )}

          <section aria-label={person ? `התמונות של ${personName || ''}` : 'התמונות של היום'}>
            {view.error && !loading && <p className="alert alert--error" role="alert">{view.error}</p>}
            {loading && <p className="empty">טוען…</p>}
            {!loading && !view.error && !view.photos.length && (
              <p className="empty">{person ? 'אין עדיין תמונות שמתויגים בהן.' : 'אין עדיין תמונות מהיום הזה.'}</p>
            )}
            {!loading && view.photos.length > 0 && (
              <ul className="journal-grid">
                {view.photos.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="journal-thumb" onClick={() => setOpen(p)}>
                      <img src={src(p.thumb)} alt={p.caption || `תמונה של ${p.by.name}`} loading="lazy" />
                      {person && <span className="journal-thumb__day">{dayLabel(dayOf(p.date))}</span>}
                      {p.tags.length > 0 && <span className="journal-thumb__tags">{p.tags.length} 👤</span>}
                      {!person && p === best && <span className="journal-thumb__best">⭐ תמונת היום</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!person && me && (
            <DayNotes key={`${date}:${view.key === key}`} date={date} notes={loading ? [] : view.notes} me={me} onNotes={(notes) => setView((v) => ({ ...v, notes }))} />
          )}
        </div>
      </article>

      {open && <PhotoViewer key={open.id} photo={open} people={people} onClose={() => setOpen(null)} onChange={replace} onRemove={removePhoto} onVotes={updateVotes} />}
    </div>
  );
};

export default Journal;
