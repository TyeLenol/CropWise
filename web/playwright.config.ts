import {defineConfig} from '@playwright/test';

const PORT=Number(process.env.E2E_PORT||8765);

/**
 * Journeys through the built app and the real backend.
 * Run `npm run build` first, then `npm run e2e`.
 * Outside services are unreachable on purpose: the backend uses the NASA copies
 * saved for the demo towns, and tests supply their own weather.
 */
export default defineConfig({
  testDir:'e2e',
  timeout:60_000,
  workers:process.env.CI?2:4,
  fullyParallel:true,
  reporter:'line',
  use:{baseURL:`http://127.0.0.1:${PORT}`,viewport:{width:390,height:844},serviceWorkers:'block'},
  webServer:{
    // An empty folder each time, so nothing saved by an earlier run can hide a problem.
    command:`AGRONEX_DATA_DIR=$(mktemp -d) python -m uvicorn backend.main:app --port ${PORT} --log-level warning`,
    cwd:'..',
    url:`http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer:false,
    stderr:'ignore',
    env:{VERCEL:'1',HTTPS_PROXY:'http://127.0.0.1:9',HTTP_PROXY:'http://127.0.0.1:9',NO_PROXY:'127.0.0.1,localhost'}
  }
});
