import { describe, expect, it } from 'vitest';
import { adminPagesFor } from './adminPages';

describe('adminPagesFor', () => {
  it('shows nothing to someone who is not an admin', () => {
    expect(adminPagesFor(null)).toEqual([]);
    expect(adminPagesFor({ isAdmin: false })).toEqual([]);
  });

  it('shows the trips page to every admin, since anyone can open and manage a trip', () => {
    const family = adminPagesFor({ isAdmin: true }).map((p) => p.path);
    const site = adminPagesFor({ isAdmin: true, isSiteAdmin: true }).map((p) => p.path);
    expect(family).toContain('/admin/trips');
    expect(site).toEqual(family);
  });
});
