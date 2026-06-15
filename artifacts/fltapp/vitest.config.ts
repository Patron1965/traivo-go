import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['__tests__/**/*.test.ts'],
    // Tysta källkodens console.log/warn/error under testkörningen — kärnlogiken
    // (offline-kö, GPS-buffring) loggar avsiktligt på fel-/retry-vägar.
    onConsoleLog: () => false,
  },
});
