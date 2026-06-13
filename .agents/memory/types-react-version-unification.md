---
name: "@types/react version unification across workspace"
description: Why a stale install made the slides artifact fail typecheck with a bigint/ReactNode error, and how the override fixes it.
---

The workspace pins `@types/react` via a `pnpm-workspace.yaml` `overrides` entry so every package resolves a single version. The intent is to stop fltapp (expo, ~19.1.x) and the web artifacts (catalog ^19.2.0) from resolving two unrelated copies, which produces spurious Ref/JSX type mismatches in shared UI deps.

**Symptom when out of sync:** a web artifact (e.g. `traivo-go-slides`) fails `tsc` with `TS2786: 'Router' cannot be used as a JSX component ... Type 'bigint' is not assignable to type 'ReactNode'`. This means the artifact resolved a *different* `@types/react` than the rest of the tree (it was resolving a root-hoisted copy instead of the pinned override version).

**Why:** `node_modules` can drift from `pnpm-workspace.yaml` when the override/catalog changed but `pnpm install` was not re-run. The lockfile may still be up to date while the on-disk `node_modules` symlinks point at a stale hoisted copy.

**How to apply:** if a web artifact shows the bigint/ReactNode JSX error, run `pnpm install` to reconcile `node_modules` with the override, then re-run `pnpm run typecheck`. Verify the artifact resolves the pinned version with `node -e "console.log(require.resolve('@types/react/package.json'))"` from inside the artifact dir — it should point at `.pnpm/@types+react@<pinned>`.
