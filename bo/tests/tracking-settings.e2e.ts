import { expect, test } from '@playwright/test';

for (const mode of ['manage', 'read', 'denied'] as const) {
  test('Settings tracker panel: ' + mode, async ({ page }) => {
    await page.route('**/apibo/auth/browser/refresh?*', route => route.fulfill({ json: { access_token: 'a'.repeat(43), expires_at: '2099-01-01T00:00:00Z', token_type: 'Bearer' } }));
    await page.route('**/apibo/auth/me?*', route => route.fulfill({ json: { id: 1, context: 'bo' } }));
    await page.route('**/apiopen/project', route => route.fulfill({ json: { data: { name: 'QA' } } }));
    await page.route('**/apibo/settings?*', route => route.fulfill({ json: { data: [{ key: 'auth.name', group: 'auth', label: 'Name', type: 'string', required: false, secret: false, configured: true, value: 'test', description: null }] } }));
    let reads = 0;
    await page.route('**/apibo/tracking?*', route => {
      reads++;
      if (mode === 'denied') return route.fulfill({ status: 403, json: { error: { code: 'forbidden' } } });
      return route.fulfill({ json: { can_manage: mode === 'manage', providers: { 'google-analytics': 'Google Analytics 4' }, data: [{ id: 'a', provider: 'google-analytics', identifier: 'G-ABC123', name: 'Audience QA', purpose: 'Statistics', description: 'Description', privacy_url: 'https://example.test/privacy', scopes: ['front'], active: true, revision: 1 }] } });
    });
    await page.goto('http://localhost:4173/settings');
    const tracker = page.locator('[data-settings-panel="tracking"]');
    await expect.poll(() => reads).toBeGreaterThan(0);
    await expect(page.locator('.bo-nav a[href$="/settings"]')).toBeVisible();
    await expect(page.locator('.bo-nav a[href$="/tracking"]')).toHaveCount(0);
    if (mode === 'denied') {
      await expect(tracker).toHaveCount(0);
      return;
    }
    await expect(tracker).toHaveCount(1);
    await expect(page.locator('details.module-group[open]')).toHaveCount(0);
    await tracker.locator('summary').click();
    await expect(tracker.getByText('Audience QA')).toBeVisible();
    const embeddedPanel = tracker.locator('.tracking-page.embedded .bo-panel');
    await expect(embeddedPanel).toHaveCSS('border-radius', '0px');
    await expect(embeddedPanel).toHaveCSS('padding-top', '0px');
    await expect(tracker.getByRole('button', { name: /Ajouter un traceur|Add tracker/ })).toHaveCount(mode === 'manage' ? 1 : 0);
    if (mode === 'manage') {
      await tracker.getByRole('button', { name: /Ajouter un traceur|Add tracker/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      const description = page.locator('#tracker-description');
      await expect(description).toHaveCSS('border-radius', '4px');
      await expect(description).toHaveCSS('min-height', '44px');
    }
  });
}
