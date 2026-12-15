import { describe, expect, it } from 'vitest';
import { adminPagesFor } from './adminPages';

describe('adminPagesFor', () => {
  it('shows nothing to someone who is not an admin', () => {
    expect(adminPagesFor(null)).toEqual([]);
    expect(adminPagesFor({ isAdmin: false })).toEqual([]);
  });

  it('hides the trips page from family admins only', () => {
    const family = adminPagesFor({ isAdmin: true }).map((p) => p.path);
    const site = adminPagesFor({ isAdmin: true, isSiteAdmin: true }).map((p) => p.path);
    expect(family).not.toContain('/admin/trips');
    expect(site).toContain('/admin/trips');
    expect(site).toHaveLength(family.length + 1);
  });
});
