import { defineConfig } from '@playwright/test';

// Override when 3100 is already used by another local server: E2E_PORT=3200 npm run test:e2e
const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  use: { baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1440, height: 1100 } },
  webServer: {
    command: `npm run dev -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    env: { DRAWING_ANALYZER_PROVIDER: 'test', DRAWING_E2E: '1' },
    timeout: 120000,
  },
});
