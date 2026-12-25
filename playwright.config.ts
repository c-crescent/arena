import { defineConfig } from '@playwright/test';

const phone = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  workers: process.env.CI ? 4 : 8,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { browserName: 'chromium', baseURL: 'http://127.0.0.1:5392' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1366, height: 768 } } },
    { name: 'portrait', use: { viewport: { width: 390, height: 844 }, ...phone } },
    { name: 'small-portrait', use: { viewport: { width: 360, height: 640 }, ...phone } },
    { name: 'landscape', use: { viewport: { width: 844, height: 390 }, ...phone } },
    { name: 'small-landscape', use: { viewport: { width: 667, height: 340 }, ...phone } },
  ],
  webServer: { command: 'npx vite --port 5392 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5392', reuseExistingServer: false },
});
