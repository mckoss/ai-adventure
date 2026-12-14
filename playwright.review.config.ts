import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e-review',
  use: { baseURL: 'http://127.0.0.1:5176/ai-adventure/', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'npm run dev -- --port 5176 --strictPort', url: 'http://127.0.0.1:5176/ai-adventure/', reuseExistingServer: false },
});
