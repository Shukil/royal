// הכנת תמונה ליומן הזיכרונות, בטלפון עצמו, לפני ההעלאה:
// מקטינים ושומרים מחדש כ-JPEG. התמונה מצוירת מחדש על canvas, ולכן בקובץ החדש אין יותר
// את פרטי המצלמה (EXIF), כולל המיקום שבו צולמה התמונה.
// הגדול נשמר ב-Google Drive באיכות גבוהה (עד 2560 פיקסלים בצד הארוך), והקטן מוצג ברשימות באתר
export const FULL_SIDE = 2560;
export const THUMB_SIDE = 480;
// Drive מקבל עד 5MB בהעלאה אחת (routes/journal.js)
export const MAX_FULL_BYTES = 4.8 * 1024 * 1024;
const QUALITIES = [0.9, 0.82, 0.72, 0.6];

// הגודל אחרי הקטנה, בלי להגדיל תמונה קטנה
export const fitSize = (width, height, maxSide) => {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

const toJpeg = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/jpeg', quality);
});

const draw = (bitmap, maxSide) => {
  const { width, height } = fitSize(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  return canvas;
};

// מחזיר { full, thumb } כ-Blob של JPEG, או זורק שגיאה אם הדפדפן לא מצליח לפתוח את הקובץ
export const prepareImage = async (file) => {
  // from-image: מסובב לפי איך שהטלפון צילם, לפני שפרטי המצלמה נמחקים
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const big = draw(bitmap, FULL_SIDE);
    let full;
    for (const q of QUALITIES) {
      full = await toJpeg(big, q);
      if (full.size <= MAX_FULL_BYTES) break;
    }
    if (full.size > MAX_FULL_BYTES) full = await toJpeg(draw(bitmap, FULL_SIDE / 2), 0.85);
    const thumb = await toJpeg(draw(bitmap, THUMB_SIDE), 0.8);
    return { full, thumb };
  } finally {
    bitmap.close?.();
  }
};

// גוף הבקשה: הקטנה ואחריה הגדולה, ו-thumbBytes אומר לשרת איפה לחתוך
export const packUpload = ({ thumb, full }) => ({ body: new Blob([thumb, full], { type: 'image/jpeg' }), thumbBytes: thumb.size });

export const photosText = (n) => (n === 1 ? 'תמונה אחת' : `${n} תמונות`);
