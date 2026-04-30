/**
 * Tiny static-only HTTP server used by the Playwright e2e suite. Serves
 * the pre-exported web bundle (built with EXPO_PUBLIC_ENABLE_TEST_BRIDGE=1)
 * on port 8081 so the existing tests can run against the default
 * `PLAYWRIGHT_BASE_URL` without standing up the Expo dev server. The
 * client still hits the real Express API on port 5000 — make sure
 * `Start application` is running when you run this.
 */
import express from 'express';
import path from 'path';
import fs from 'fs';

const PORT = Number(process.env.SPA_PORT ?? 8081);
const ROOT = path.resolve(process.cwd(), 'server', 'static-web-test');

if (!fs.existsSync(path.join(ROOT, 'index.html'))) {
  console.error(
    `[serve-test-spa] No index.html under ${ROOT}. Build the test bundle first:\n` +
      `  EXPO_PUBLIC_ENABLE_TEST_BRIDGE=1 npx expo export -p web ` +
      `--output-dir server/static-web-test --clear`,
  );
  process.exit(1);
}

const app = express();

app.use(
  express.static(ROOT, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

app.get('*', (_req, res) => {
  res.sendFile(path.join(ROOT, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[serve-test-spa] SPA available at http://localhost:${PORT}/`);
  console.log(`[serve-test-spa] Serving ${ROOT}`);
});
