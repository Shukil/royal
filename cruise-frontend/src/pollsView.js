// חישובים לתצוגת הסקרים (Polls.jsx), בלי React, כדי שאפשר יהיה לבדוק אותם

// אחוז הקולות של כל תשובה, מעוגל. 0 כשאין קולות
export const percentOf = (count, total) => (total ? Math.round((count / total) * 100) : 0);

// התשובות שקיבלו הכי הרבה קולות (יותר מאחת בתיקו). אין מובילה כשאין קולות
export const leaders = (options) => {
  const top = Math.max(0, ...options.map((o) => o.count));
  if (!top) return [];
  return options.map((o, i) => (o.count === top ? i : -1)).filter((i) => i >= 0);
};

// טופס סקר חדש: התשובות שמולאו, בלי רווחים מיותרים ובלי שורות ריקות
export const filledOptions = (options) => options.map((o) => o.trim()).filter(Boolean);

// "3 הצביעו" / "הצבעה אחת" / "עוד לא הצביעו"
export const votesText = (total) => {
  if (!total) return 'עוד לא הצביעו';
  return total === 1 ? 'הצבעה אחת' : `${total} הצבעות`;
};
