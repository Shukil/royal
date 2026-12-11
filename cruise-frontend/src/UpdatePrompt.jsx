import { useSyncExternalStore } from 'react';
import { applyUpdate, dismissUpdate, shouldShowUpdatePrompt, subscribeUpdate } from './appUpdate';

// שאלה קטנה כשיש גרסה חדשה של האתר (appUpdate.js). הדף לא מתרענן לבד, כדי לא לאבד מה שמקלידים
const UpdatePrompt = () => {
  const show = useSyncExternalStore(subscribeUpdate, shouldShowUpdatePrompt, () => false);
  if (!show) return null;
  return (
    <div className="update-prompt" role="status">
      <p>יש גרסה חדשה של האתר. לעדכן עכשיו? הדף ייטען מחדש.</p>
      <div className="update-prompt__actions">
        <button type="button" className="btn btn--primary btn--sm" onClick={applyUpdate}>
          לעדכן
        </button>
        <button type="button" className="btn btn--outline btn--sm" onClick={dismissUpdate}>
          אחר כך
        </button>
      </div>
    </div>
  );
};

export default UpdatePrompt;
