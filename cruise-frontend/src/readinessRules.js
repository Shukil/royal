import { prepSummary } from './offlinePlan';

// מה האתר מדווח לדף "מי מוכן לטיול" ומתי (readiness.js). כאן רק חישובים, כדי שאפשר לבדוק אותם
export const REPORT_EVERY = 12 * 60 * 60 * 1000;

// מה נשלח. prepResult: 'full' / 'mostly' / 'partial' (offlinePlan.js), או null אם עוד לא הכינו
export const readinessPayload = ({ installed, prepared }) => {
  const result = prepSummary(prepared);
  return {
    installed: Boolean(installed),
    prepAt: prepared?.at && result !== 'none' ? prepared.at : null,
    prepResult: result === 'none' ? null : result,
  };
};

const sameAs = (a, b) => a && b && a.installed === b.installed && a.prepAt === b.prepAt && a.prepResult === b.prepResult;

// האם לשלוח עכשיו: שינוי מהדיווח הקודם של אותו משתמש, או שעבר מספיק זמן
export const shouldReport = ({ last, userId, payload, now, online }) => {
  if (!online || !userId) return false;
  if (!last || last.userId !== userId || !sameAs(last.payload, payload)) return true;
  return !(now - last.at < REPORT_EVERY && now >= last.at);
};
