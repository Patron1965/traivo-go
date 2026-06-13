---
name: "@types/react version unification across workspace"
description: Why a stale install made the slides artifact fail typecheck with a bigint/ReactNode error, and how the override fixes it.
---

The workspace pins `@types/react` via a `pnpm-workspace.yaml` `overrides` entry so every package resolves a single version. The intent is to stop fltapp (expo, ~19.1.x) and the web artifacts (catalog ^19.2.0) from resolving two unrelated copies, which produces spurious Ref/JSX type mismatches in shared UI deps.

**Symptom when out of sync:** a web artifact (e.g. `traivo-go-slides`) fails `tsc` with `TS2786: 'Router' cannot be used as a JSX component ... Type 'bigint' is not assignable to type 'ReactNode'`. This means the artifact resolved a *different* `@types/react` than the rest of the tree (it was resolving a root-hoisted copy instead of the pinned override version).

**Why:** `node_modules` can drift from `pnpm-workspace.yaml` when the override/catalog changed but `pnpm install` was not re-run. The lockfile may still be up to date while the on-disk `node_modules` points at a stale hoisted copy.

**Gotcha — plain `pnpm install` will NOT fix a stale hoisted orphan.** The drift can take the form of a *real (non-symlink) directory* at the root `node_modules/@types/react` left over from an old version (e.g. 18.3.12), not present in the lockfile or the `.pnpm` store. Because the lockfile is "up to date", `pnpm install` reports "Already up to date" and never touches it. To clear it, delete the stale dir (`rm -rf node_modules/@types/react node_modules/@types/react-dom`) and run `pnpm install --force`. After this, only packages that actually depend on React resolve `@types/react` (all at the pinned 19.1.17); non-React packages — api-server, the libs, scripts — correctly resolve nothing, which is the healthy state.

**Automated guard:** `pnpm --filter @workspace/scripts run check-types-react` (also registered as the `deps-react-types` validation step) resolves `@types/react` from every React-consuming workspace package and fails if any differs from the `overrides` pin in `pnpm-workspace.yaml`. Run it (or the validation) to catch drift early instead of via a confusing JSX type error.

**How to apply:** if a web artifact shows the bigint/ReactNode JSX error, first check the root with `node -e "console.log(require('./node_modules/@types/react/package.json').version)"`. If it is not the pinned version, do the force-reconcile above, then re-run `pnpm run typecheck`. Verify each React artifact resolves the pinned version with `node -e "console.log(require.resolve('@types/react/package.json'))"` from inside the artifact dir — it should point at `.pnpm/@types+react@<pinned>`. **Always run `pnpm install` after editing the catalog or overrides in `pnpm-workspace.yaml`, since the on-disk tree does not update on its own.**
