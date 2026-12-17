import {defineConfig, devices} from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173/pettwin-pwa/';
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.js',
  workers: 2,
  use: {baseURL, trace: 'retain-on-failure'},
  projects: [
    {name: 'chromium', use: {browserName: 'chromium', viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true}},
    {name: 'webkit', use: {...devices['iPhone 13']}}
  ],
  webServer: {
    command: 'npm run preview',
    url: baseURL,
    env: {PETTWIN_BASE: '/pettwin-pwa/'},
    reuseExistingServer: false
  }
});
