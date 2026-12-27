import { expect, test } from '@playwright/test';

// Only phones and tablets may install the game; a computer must see no change at all.
test('phones are offered the install and computers are not', async ({ page, isMobile }) => {
  await page.route(/hearthstone\.wiki\.gg/, (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#app')).not.toBeEmpty();
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(isMobile ? 1 : 0);
  if (!isMobile) return;
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ display: 'fullscreen', orientation: 'landscape' });
  for (const { src } of manifest.icons) expect((await page.request.get(`/${src}`)).ok()).toBe(true);
});
