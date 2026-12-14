import { describe, expect, it } from 'vitest';
import { adapterText, countryCard, COUNTRIES, driveText, GUIDE_COUNTRY, voltsText } from './countryInfo';
import { guideOrder } from './destinations';

describe('כרטיס מדינה', () => {
  it('יש כרטיס לכל מדריך יעד וגם לרומא', () => {
    for (const id of guideOrder) expect(countryCard(GUIDE_COUNTRY[id])).not.toBeNull();
    expect(countryCard('it').name).toBe('איטליה');
  });

  it('מטען דו-פיני נכנס, תקע ישראלי של שלושה פינים צריך מתאם', () => {
    for (const code of ['it', 'gr', 'tr']) {
      expect(adapterText(code)).toContain('נכנס בלי מתאם');
      expect(adapterText(code)).toContain('שלושה פינים צריך מתאם');
    }
  });

  it('מתח כמו בבית ונוסעים בצד ימין', () => {
    for (const code of Object.keys(COUNTRIES)) {
      expect(voltsText(code)).toContain('כמו בבית');
      expect(driveText(code)).toBe('בצד ימין, כמו בבית');
    }
  });

  it('לכל מדינה יש טיפ, מספר חירום ושקעים', () => {
    for (const code of Object.keys(COUNTRIES)) {
      const card = countryCard(code);
      expect(card.tipping.length).toBeGreaterThan(10);
      expect(card.facts.map((f) => f.label)).toEqual(['שקעים', 'מתח', 'נוסעים', 'חירום']);
    }
  });

  it('מדינה בלי מידע: אין כרטיס ואין טקסט', () => {
    expect(countryCard('xx')).toBeNull();
    expect(adapterText('xx')).toBe('');
  });
});
