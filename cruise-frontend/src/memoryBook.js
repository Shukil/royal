// סיכום לשער של ספר הזיכרונות: כמה ימים, תמונות ושורות, ומי השתתף (העלה, כתב או תויג)
export const bookSummary = (days) => {
  const people = new Set();
  let photos = 0;
  let notes = 0;
  days.forEach((d) => {
    photos += d.photos.length;
    notes += d.notes.length;
    d.notes.forEach((n) => people.add(n.name));
    d.photos.forEach((p) => {
      people.add(p.by.name);
      p.tags.forEach((t) => people.add(t.name));
    });
  });
  people.delete('משתמש שנמחק');
  return { days: days.length, photos, notes, people: [...people].sort((a, b) => a.localeCompare(b, 'he')) };
};

// "תמונת היום": התמונה שהכי הרבה בחרו בה באותו יום (לפחות אחד). בתיקו - זו שעלתה קודם
export const photoOfDay = (photos) => {
  let best = null;
  for (const p of photos || []) {
    if ((p.votes || 0) > 0 && (!best || p.votes > best.votes)) best = p;
  }
  return best;
};

// התמונות של יום, עם תמונת היום ראשונה (לספר הזיכרונות)
export const bestFirst = (photos) => {
  const best = photoOfDay(photos);
  return best ? [best, ...photos.filter((p) => p !== best)] : photos;
};

// "בחירה אחת", "3 בחירות"
export const votesText = (n) => (n === 1 ? 'בחירה אחת' : `${n} בחירות`);
