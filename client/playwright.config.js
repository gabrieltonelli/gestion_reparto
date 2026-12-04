import { defineConfig, devices } from '@playwright/test';

const CLIENT_PORT = Number(process.env.PLAYWRIGHT_CLIENT_PORT || 5179);
const SERVER_PORT = Number(process.env.PLAYWRIGHT_SERVER_PORT || 4009);

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${CLIENT_PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npm run start',
      cwd: '../server',
      port: SERVER_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
      env: {
        ...process.env,
        PORT: String(SERVER_PORT),
        CLIENT_URL: `http://127.0.0.1:${CLIENT_PORT}`,
      },
    },
    {
      command: `npx vite --port ${CLIENT_PORT} --host 127.0.0.1 --strictPort`,
      port: CLIENT_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
      env: {
        ...process.env,
        VITE_DEV_SERVER_PROXY_TARGET: `http://127.0.0.1:${SERVER_PORT}`,
      },
    },
  ],
});
