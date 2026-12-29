import { defineConfig } from '@playwright/test';
import path from 'node:path';

const repositoryRoot = path.resolve(__dirname, '../..');
const projectServiceRoot = path.resolve(repositoryRoot, 'apps/project-service');

export default defineConfig({
   testDir: './e2e',
   outputDir: './test-results/issue-bulk-actions',
   fullyParallel: false,
   workers: 1,
   timeout: 45_000,
   expect: { timeout: 10_000 },
   reporter: 'list',
   use: {
      baseURL: 'http://127.0.0.1:3001',
      trace: 'retain-on-failure',
   },
   webServer: [
      {
         command: 'node --import tsx src/modules/issues/issue-bulk-e2e-server.ts',
         cwd: projectServiceRoot,
         url: 'http://127.0.0.1:3305/circle/api/__e2e/health',
         reuseExistingServer: false,
         timeout: 120_000,
         env: {
            ...process.env,
            CIRCLE_E2E_HARNESS: '1',
            CIRCLE_E2E_API_PORT: '3305',
         },
         gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
      },
      {
         command: 'pnpm dev',
         cwd: path.resolve(repositoryRoot, 'apps/web'),
         url: 'http://127.0.0.1:3001',
         reuseExistingServer: false,
         timeout: 120_000,
         env: {
            ...process.env,
            NEXT_PUBLIC_API_URL: 'http://127.0.0.1:3305',
            // The Google sign-in library crashes the login page without a client id.
            NEXT_PUBLIC_GOOGLE_CLIENT_ID: 'e2e-client-id',
            CIRCLE_E2E_HARNESS: '1',
         },
         gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
      },
   ],
});
