import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from './api';
import { SYNCED, applyCabinPending, entriesOf, sendOrQueue, useOutbox } from './outbox';
import { useUser } from './session';
import PageTabs from './PageTabs';

// מזהה לכל משימה שנוספה מהטלפון, כדי שהשרת לא ייצור אותה פעמיים אם השליחה חוזרת אחרי ניתוק
const newClientId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const CabinChecklist = () => {
  const [tasks, setTasks] = useState([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [assignee, setAssignee] = useState('');
  const [error, setError] = useState('');

  // פרטי המשתמש המחובר (השרת עצמו קובע את החדר והשם לפי ההתחברות)
  const user = useUser();
  const cabinNumber = user?.cabinNumber;
  const userId = user?.id ? String(user.id) : null;
  const myName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.name || '';

  // שינויים שנשמרו בטלפון בלי חיבור ועוד לא נשלחו (outbox.js) מוצגים מעל מה שבשרת
  const pending = entriesOf(useOutbox(), userId).filter((e) => e.kind.startsWith('cabin-'));
  const shown = applyCabinPending(tasks, pending, myName);

  // טעינת המשימות של החדר מהשרת
  const fetchTasks = useCallback(() => {
    if (!cabinNumber) return;
    api.get(`/cabin-tasks/${cabinNumber}`)
      .then((response) => setTasks(response.data))
      .catch((error) => console.error('שגיאה בטעינת משימות', error));
  }, [cabinNumber]);

  useEffect(fetchTasks, [fetchTasks]);

  // כשהשינויים שחיכו בטלפון נשלחו, טוענים את הרשימה מהשרת
  useEffect(() => {
    const onSynced = (e) => e.detail?.kinds?.some((k) => k.startsWith('cabin-')) && fetchTasks();
    window.addEventListener(SYNCED, onSynced);
    return () => window.removeEventListener(SYNCED, onSynced);
  }, [fetchTasks]);

  // שולח לשרת, ובלי חיבור שומר בטלפון. אחרי שליחה מרעננים (כולל מה ששותפים לחדר שינו בינתיים)
  const change = async (entry, send, failMessage) => {
    setError('');
    try {
      const result = await sendOrQueue({ area: 'cabin', entry: { ...entry, userId, cabinNumber }, send });
      if (!result.queued) fetchTasks();
      return true;
    } catch (err) {
      setError(errorMessage(err, failMessage));
      return false;
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    const clientId = newClientId();
    const ok = await change(
      { kind: 'cabin-add', clientId, text, assignedTo: assignee.trim() },
      (opts) => api.post('/cabin-tasks', { text, assignedTo: assignee, clientId }, opts),
      'הוספת המשימה נכשלה.',
    );
    if (ok) {
      setNewTaskText('');
      setAssignee('');
    }
  };

  // מחיקת משימה (למשל עם טעות כתיב). הרשימה משותפת, אז מוחקים רק אחרי אישור
  const deleteTask = (task) => {
    if (!window.confirm(`למחוק את המשימה "${task.text}"? היא תימחק גם לשותפים לחדר.`)) return;
    change(
      { kind: 'cabin-delete', id: task._id },
      (opts) => api.delete(`/cabin-tasks/${task._id}`, opts),
      'המחיקה נכשלה.',
    );
  };

  // סימון כבוצע או ביטול הסימון. השרת רושם מי סימן
  const toggleTaskCompletion = (task) =>
    change(
      { kind: 'cabin-toggle', id: task._id, from: task.isCompleted, done: !task.isCompleted },
      (opts) => api.put(`/cabin-tasks/${task._id}`, { isCompleted: !task.isCompleted }, opts),
      'הסימון נכשל.',
    );

  if (!user) {
    return (
      <div className="page">
        <div className="empty">
          <p>כדי לראות את הצ'ק ליסט של החדר צריך להתחבר.</p>
          <Link to="/login" className="btn btn--primary">להתחברות</Link>
        </div>
      </div>
    );
  }

  const doneCount = shown.filter((t) => t.isCompleted).length;

  return (
    <div className="page">
      <PageTabs group="cabin" />
      <article className="card">
        <header className="card__header">
          <h1 className="card__title">צ'ק ליסט חדר {user.cabinNumber}</h1>
          <p className="card__lead">שלום {user.name}! כאן מנהלים את המשימות המשותפות לחדר.</p>
        </header>

        <div className="card__body">
          {error && <p className="alert alert--error" role="alert">{error}</p>}
          {pending.length > 0 && (
            <p className="alert alert--info" role="status">
              🕓 יש שינויים שנשמרו בטלפון. הם יישלחו לבד כשיהיה חיבור לאינטרנט, ואז יופיעו גם אצל השותפים לחדר.
            </p>
          )}

          {/* טופס הוספת משימה */}
          <form onSubmit={handleAddTask} className="task-form">
            <div className="field">
              <label className="field__label" htmlFor="task-text">משימה חדשה</label>
              <input
                id="task-text"
                className="input"
                type="text"
                placeholder="מה צריך להביא/לעשות?"
                maxLength={300}
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="task-assignee">באחריות מי?</label>
              <input
                id="task-assignee"
                className="input"
                type="text"
                placeholder="למשל: דנה"
                maxLength={60}
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn--gold">הוסף משימה</button>
          </form>

          {shown.length > 0 && (
            <div className="progress">
              <div className="progress__text">
                <span id="cabin-progress-label">התקדמות החדר</span>
                <span>{doneCount} מתוך {shown.length} בוצעו</span>
              </div>
              <div
                className="progress__bar"
                role="progressbar"
                aria-labelledby="cabin-progress-label"
                aria-valuemin={0}
                aria-valuemax={shown.length}
                aria-valuenow={doneCount}
              >
                <div className="progress__fill" style={{ width: `${(doneCount / shown.length) * 100}%` }} />
              </div>
            </div>
          )}

          {/* רשימת המשימות */}
          {shown.length === 0 ? (
            <p className="empty">אין עדיין משימות לחדר זה. אתם מוכנים להפלגה!</p>
          ) : (
            <ul className="tasks">
              {shown.map(task => (
                <li key={task._id} className={`task${task.isCompleted ? ' is-done' : ''}`}>
                  <input
                    id={`task-${task._id}`}
                    className="task__check"
                    type="checkbox"
                    checked={task.isCompleted}
                    onChange={() => toggleTaskCompletion(task)}
                  />
                  <label htmlFor={`task-${task._id}`} className="task__label">
                    <span className="task__text">{task.text}</span>
                    <span className="task__meta">
                      <span>נוצר ע"י {task.createdBy}</span>
                      {task.assignedTo && (
                        <span className="task__assignee">באחריות: {task.assignedTo}</span>
                      )}
                      {task.isCompleted && (
                        <span className="task__done-by">✓ בוצע ע"י {task.completedBy}</span>
                      )}
                      {task.pending && <span className="pending-mark">🕓 ממתין לשליחה</span>}
                    </span>
                  </label>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    aria-label={`מחיקת המשימה: ${task.text}`}
                    title="מחיקת המשימה"
                    onClick={() => deleteTask(task)}
                  >
                    🗑️
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </article>
    </div>
  );
};

export default CabinChecklist;
