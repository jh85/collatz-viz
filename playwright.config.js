import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  use: {
    baseURL: 'http://127.0.0.1:4197',
    channel: existsSync('/usr/bin/google-chrome') ? 'chrome' : undefined,
    viewport: { width: 1366, height: 810 },
    permissions: ['clipboard-read', 'clipboard-write']
  },
  webServer: {
    command: 'node server.mjs',
    env: { PORT: '4197', HOST: '127.0.0.1' },
    url: 'http://127.0.0.1:4197',
    reuseExistingServer: false
  }
})
