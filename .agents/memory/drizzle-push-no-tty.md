---
name: drizzle-kit push in non-TTY environments
description: drizzle-kit push hangs/fails when schema changes require truncation and there's no TTY
---

## Rule
`pnpm --filter @workspace/db run push` and `push-force` both fail non-interactively when the schema change requires confirmation (e.g. adding a unique constraint to a table with data, or dropping columns). Use the `ensure-tables` script instead.

**Why:** drizzle-kit's push prompts "Do you want to truncate X table?" and crashes when `process.stdin.isTTY` is false (CI, bash subshells). Even `--force` doesn't bypass TTY detection for data-loss operations.

**How to apply:**
- For new tables: `pnpm --filter @workspace/scripts run ensure-tables` — creates tables with `CREATE TABLE IF NOT EXISTS` (no prompts)
- Script lives at `scripts/src/ensure-tables.ts`
- Avoid unique constraints in the Drizzle schema when the table might have existing data — use application-level deduplication or a plain index instead
- For schema changes on existing prod data: use raw SQL ALTER TABLE directly via psql or a migration script
