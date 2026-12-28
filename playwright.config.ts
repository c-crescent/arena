import { defineConfig } from '@playwright/test';

const phone = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const oneSize = /@one-size/; // tests that run on the desktop only

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  // The tests mostly wait, so 8 at once suit a fast computer. GitHub's 4-core runner times out with more than 4.
  workers: process.env.CI ? 4 : 8,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:5392' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'landscape', use: { viewport: { width: 844, height: 390 }, ...phone }, grepInvert: oneSize },
    { name: 'small-landscape', use: { viewport: { width: 667, height: 340 }, ...phone }, grepInvert: oneSize },
  ],
  webServer: { command: 'npx vite --port 5392 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5392', reuseExistingServer: false },
});
