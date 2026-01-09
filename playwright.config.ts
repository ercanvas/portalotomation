import { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
    use: {
        headless: false, // Headful mode is required for certificate app
        viewport: { width: 1366, height: 768 },
        ignoreHTTPSErrors: true,
        actionTimeout: 15000,
        navigationTimeout: 30000,
        launchOptions: {
            slowMo: 50, // Human-like speed
        }
    },
    timeout: 120000, // Global timeout
    retries: 1,
};
export default config;
