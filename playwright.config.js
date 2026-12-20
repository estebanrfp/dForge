import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: 'http://localhost:5178/',
    viewport: { width: 1400, height: 860 },
    trace: 'on-first-retry',
    launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] }
  },
  projects: [{ name: 'chromium', use: { channel: 'chromium' } }],
  webServer: { command: 'PORT=5178 bun serve.js', url: 'http://localhost:5178/', reuseExistingServer: false }
})
