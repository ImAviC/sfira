const { defineConfig, devices } = require('@playwright/test');

// iPhone screen, touch and user agent, but in Chromium. This is not Safari: any change to saving
// or sending still needs the manual iPhone steps in docs/SPEC.md.
const { defaultBrowserName, ...iphone } = devices['iPhone 13'];

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    ...iphone,
    browserName: 'chromium',
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    // Nothing but this machine resolves, so a test can never reach the real sheet.
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] },
  },
});
