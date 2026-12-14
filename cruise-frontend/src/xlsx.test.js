import { describe, expect, it } from 'vitest';
import { buildXlsx, columnName, crc32, fileName, sheetNames, zip } from './xlsx';

const text = (bytes) => new TextDecoder().decode(bytes);

describe('קובץ אקסל בלי ספרייה', () => {
  it('CRC32 תקני', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('zip: חתימות, שמות ותוכן בלי דחיסה', () => {
    const out = zip([{ name: 'a.txt', data: new TextEncoder().encode('שלום') }]);
    const view = new DataView(out.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(out.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(out.length - 22 + 10, true)).toBe(1);
    expect(text(out)).toContain('a.txt');
    expect(text(out)).toContain('שלום');
  });

  it('עמודות ושמות גיליונות', () => {
    expect([0, 25, 26, 27, 701].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ']);
    expect(sheetNames(['לו״ז', 'א/ב', 'לו״ז', ''])).toEqual(['לו״ז', 'א ב', 'לו״ז 2', 'גיליון 4']);
    expect(sheetNames(['x'.repeat(40)])[0]).toHaveLength(31);
  });

  it('הגיליונות: מימין לשמאל, שורה ראשונה מודגשת, טקסט מוגן ומספרים כמספרים', () => {
    const out = text(buildXlsx([{ name: 'משתתפים', rows: [['שם', 'גיל'], ['נועה & דן <x>', 7]] }]));
    expect(out).toContain('xl/worksheets/sheet1.xml');
    expect(out).toContain('rightToLeft="1"');
    expect(out).toContain('<c r="A1" s="1" t="inlineStr">');
    expect(out).toContain('נועה &amp; דן &lt;x&gt;');
    expect(out).toContain('<c r="B2"><v>7</v></c>');
    expect(out).toContain('<sheet name="משתתפים" sheetId="1" r:id="rId1"/>');
  });

  it('שם הקובץ מהשם של הטיול', () => {
    expect(fileName('הפלגה: משפחתית', '2027-08-12')).toBe('הפלגה משפחתית 2027-08-12.xlsx');
    expect(fileName('')).toBe('טיול.xlsx');
  });
});
