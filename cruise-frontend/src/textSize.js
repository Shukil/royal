// גודל הטקסט באתר, לבחירה בפרופיל. נשמר במכשיר (לא בחשבון), כי בטלפון קטן צריך אולי גדול יותר מאשר במחשב.
// כל הגדלים באתר ב-rem, אז מספיק לשנות את גודל הבסיס של הדף (styles/base.css) והכול גדל יחד.
export const KEY = 'royal-text-size';

export const TEXT_SIZES = [
  { id: 'normal', label: 'רגיל' },
  { id: 'large', label: 'גדול' },
  { id: 'xl', label: 'גדול מאוד' },
];

const known = (id) => TEXT_SIZES.some((s) => s.id === id);
const storage = () => (typeof localStorage === 'undefined' ? null : localStorage);
const page = () => (typeof document === 'undefined' ? null : document.documentElement);

export const readTextSize = (store = storage()) => {
  try {
    const id = store?.getItem(KEY);
    return known(id) ? id : 'normal';
  } catch {
    return 'normal';
  }
};

// מסמן את הדף (data-text-size) לפי הגודל. רגיל = בלי סימון, כמו שהאתר היה עד עכשיו
export const showTextSize = (id, root = page()) => {
  if (!root) return;
  if (known(id) && id !== 'normal') root.dataset.textSize = id;
  else delete root.dataset.textSize;
};

export const setTextSize = (id, { store = storage(), root = page() } = {}) => {
  const size = known(id) ? id : 'normal';
  try {
    if (size === 'normal') store?.removeItem(KEY);
    else store?.setItem(KEY, size);
  } catch {
    // אחסון מלא או חסום: הגודל עדיין משתנה עד שסוגרים את הדף
  }
  showTextSize(size, root);
  return size;
};

// בטעינת האתר: הגודל שנבחר קודם במכשיר הזה
export const startTextSize = (opts = {}) => {
  const size = readTextSize(opts.store);
  showTextSize(size, opts.root);
  return size;
};
