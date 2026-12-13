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
