---
name: fltapp vitest setup
description: How unit/integration tests for the Expo fltapp run, and the seams they depend on.
---

# fltapp unit/integration testing

Tests live in `artifacts/fltapp/__tests__/*.test.ts`, run with `vitest run` (script
`test` in fltapp package.json; root `test` = `pnpm -r --if-present run test`; also
registered as a validation command).

## Decisions / gotchas (not obvious from code)

- **node environment, mock the native layer.** The vitest config uses
  `environment: 'node'` (no jsdom, no jest-expo/react-native preset). React Native
  platform modules are stubbed per-test with `vi.mock`: `react-native`
  (`Platform`/`AppState`), `@react-native-async-storage/async-storage` (in-memory Map,
  **default export**), `@react-native-community/netinfo` (**default export**), plus
  `../lib/query-client`, `../lib/haptics`, `../lib/settings`. Do NOT add a RN test
  preset to "fix" imports — mocking the few boundaries is intentional and lighter.
  **Why:** the logic under test (offline queue, GPS buffer) is platform-agnostic; a
  full RN runtime is unnecessary and fragile.

- **offlineQueue is a module singleton.** Tests get a fresh instance with
  `vi.resetModules()` + `await import('../utils/offlineQueue')` in `beforeEach`.
  Without this, queue/conflict state leaks across tests.

- **Retry paths need fake timers.** GPS `sendPositionGlobal` retries on a real delay;
  tests use `vi.useFakeTimers()` + `await vi.runAllTimersAsync()`.

- **Test seams in `hooks/useGpsTracking.ts`.** `bufferPosition`, `flushPositionBuffer`,
  `sendPositionGlobal`, `POSITION_BUFFER_KEY`, `MAX_BUFFER_SIZE`, `MAX_SEND_RETRIES`
  are exported ONLY so tests can reach them. They look export-only from outside the
  hook — do NOT delete them as "unused exports" or the GPS tests break.

- **vitest is not in the workspace catalog.** It resolves transitively/hoisted at the
  root; fltapp declares `vitest` as a plain `^` devDependency (no `catalog:`).
