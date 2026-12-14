// כרטיס מדינה למדריכי היעדים: חשמל, טיפים, צד הנסיעה וטלפון חירום.
// מידע כללי שלא משתנה מיום ליום, בלי שירות חיצוני, אז הוא עובד גם בלי אינטרנט.
// בישראל המתח 230V והשקעים מסוג H, אבל רוב המטענים הדו-פיניים הם מסוג C (Europlug).

// המדינה של כל מדריך יעד, לאזהרת המסע ולכרטיס המדינה (DestinationGuide.jsx)
export const GUIDE_COUNTRY = { santorini: 'gr', mykonos: 'gr', kusadasi: 'tr', naples: 'it' };

const ISRAEL = { types: ['H', 'C'], volts: 230, hz: 50 };

export const COUNTRIES = {
  it: {
    name: 'איטליה',
    plugs: ['C', 'F', 'L'],
    volts: 230,
    hz: 50,
    drive: 'right',
    emergency: '112',
    tipping:
      'לא חובה. במסעדות יש בדרך כלל "coperto" (תוספת לשולחן) ולפעמים גם "servizio" בחשבון. מי שמרוצה משאיר כמה יורו או מעגל למעלה.',
  },
  gr: {
    name: 'יוון',
    plugs: ['C', 'F'],
    volts: 230,
    hz: 50,
    drive: 'right',
    emergency: '112',
    tipping: 'במסעדות נהוג להשאיר כ-5–10% במזומן על השולחן. במונית מעגלים למעלה.',
  },
  tr: {
    name: 'טורקיה',
    plugs: ['C', 'F'],
    volts: 230,
    hz: 50,
    drive: 'right',
    emergency: '112',
    tipping:
      'במסעדות נהוג כ-5–10% (bahşiş), אם השירות לא כבר בחשבון. במונית מעגלים למעלה. כדאי להחזיק שטרות קטנים.',
  },
};

// סוגי התקעים שלנו שנכנסים לשקעים במדינה. C נכנס ל-C, ל-F ול-L, ו-H רק ל-H
const fits = (plug, sockets) => {
  if (plug === 'H') return sockets.includes('H');
  if (plug === 'C') return sockets.some((s) => ['C', 'E', 'F', 'J', 'K', 'L', 'H'].includes(s));
  return sockets.includes(plug);
};

export const adapterText = (code) => {
  const c = COUNTRIES[code];
  if (!c) return '';
  const two = fits('C', c.plugs);
  const three = fits('H', c.plugs);
  if (two && three) return 'לא צריך מתאם: גם התקעים הישראליים נכנסים לשקעים.';
  if (two) return 'מטען דו-פיני (רוב מטעני הטלפונים) נכנס בלי מתאם. תקע ישראלי של שלושה פינים צריך מתאם.';
  return 'צריך מתאם לכל תקע ישראלי.';
};

export const voltsText = (code) => {
  const c = COUNTRIES[code];
  if (!c) return '';
  const same = c.volts === ISRAEL.volts && c.hz === ISRAEL.hz;
  return `${c.volts}V · ${c.hz}Hz${same ? ', כמו בבית. לא צריך שנאי.' : ', שונה מבבית: כדאי לבדוק שהמכשיר תומך.'}`;
};

export const driveText = (code) => {
  const c = COUNTRIES[code];
  if (!c) return '';
  return c.drive === 'left' ? 'בצד שמאל, הפוך מבבית' : 'בצד ימין, כמו בבית';
};

export const countryCard = (code) => {
  const c = COUNTRIES[code];
  if (!c) return null;
  return {
    name: c.name,
    facts: [
      { label: 'שקעים', value: `סוג ${c.plugs.join(', ')}` },
      { label: 'מתח', value: voltsText(code) },
      { label: 'נוסעים', value: driveText(code) },
      { label: 'חירום', value: c.emergency },
    ],
    adapter: adapterText(code),
    tipping: c.tipping,
  };
};
