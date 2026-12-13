import { describe, expect, it } from 'vitest';
import { fitSize, packUpload, photosText } from './journalImage';

describe('fitSize', () => {
  it('מקטין את הצד הארוך ושומר על היחס', () => {
    expect(fitSize(4032, 3024, 2560)).toEqual({ width: 2560, height: 1920 });
    expect(fitSize(3024, 4032, 480)).toEqual({ width: 360, height: 480 });
  });

  it('לא מגדיל תמונה קטנה', () => {
    expect(fitSize(800, 600, 2560)).toEqual({ width: 800, height: 600 });
  });
});

describe('packUpload', () => {
  it('שם את הקטנה לפני הגדולה ומודיע איפה לחתוך', async () => {
    const thumb = new Blob([new Uint8Array([1, 2, 3])]);
    const full = new Blob([new Uint8Array([4, 5, 6, 7])]);
    const { body, thumbBytes } = packUpload({ thumb, full });
    expect(thumbBytes).toBe(3);
    expect(body.size).toBe(7);
    expect(body.type).toBe('image/jpeg');
  });
});

it('photosText', () => {
  expect(photosText(1)).toBe('תמונה אחת');
  expect(photosText(4)).toBe('4 תמונות');
});
