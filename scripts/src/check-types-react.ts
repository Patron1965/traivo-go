import { createRequire } from "node:module";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

/**
 * Guard against `@types/react` version drift.
 *
 * The workspace pins `@types/react` to a single version via the `overrides`
 * entry in `pnpm-workspace.yaml`. When `node_modules` drifts from that pin (e.g.
 * a stale hoisted copy survives a catalog/override change without a reinstall),
 * a React-consuming artifact can silently resolve a *different* `@types/react`
 * than the rest of the tree. That surfaces much later as a confusing
 * `bigint`/`ReactNode` JSX type error instead of a clear dependency problem.
 *
 * This script resolves `@types/react` from every React-consuming workspace
 * package and fails fast if any of them resolves a version other than the pin.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function readJson(path: string): any {
  return JSON.parse(readFileSync(path, "utf8"));
}

function getPinnedVersion(): string {
  const workspacePath = join(ROOT, "pnpm-workspace.yaml");
  const workspace = parseYaml(readFileSync(workspacePath, "utf8")) ?? {};
  const pinned = workspace?.overrides?.["@types/react"];
  if (typeof pinned !== "string" || pinned.trim() === "") {
    throw new Error(
      `Could not find a pinned "@types/react" version in the "overrides" section of pnpm-workspace.yaml. ` +
        `Add an entry like:\n  overrides:\n    "@types/react": "19.1.17"`,
    );
  }
  return pinned.trim();
}

function getWorkspacePackageDirs(): string[] {
  const workspacePath = join(ROOT, "pnpm-workspace.yaml");
  const workspace = parseYaml(readFileSync(workspacePath, "utf8")) ?? {};
  const patterns: string[] = Array.isArray(workspace?.packages)
    ? workspace.packages
    : [];

  const dirs = new Set<string>();
  for (const pattern of patterns) {
    if (pattern.endsWith("/*")) {
      const base = join(ROOT, pattern.slice(0, -2));
      if (!existsSync(base)) continue;
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const dir = join(base, entry.name);
        if (existsSync(join(dir, "package.json"))) dirs.add(dir);
      }
    } else {
      const dir = join(ROOT, pattern);
      if (existsSync(join(dir, "package.json"))) dirs.add(dir);
    }
  }
  return [...dirs];
}

function dependsOnTypesReact(pkgJson: any): boolean {
  for (const field of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
  ]) {
    if (pkgJson?.[field]?.["@types/react"]) return true;
  }
  return false;
}

function resolveTypesReactVersion(packageDir: string): string {
  const require = createRequire(join(packageDir, "package.json"));
  const resolved = require.resolve("@types/react/package.json");
  return readJson(resolved).version as string;
}

function main(): void {
  const pinned = getPinnedVersion();
  const dirs = getWorkspacePackageDirs();

  const consumers: { name: string; dir: string }[] = [];
  for (const dir of dirs) {
    const pkgJson = readJson(join(dir, "package.json"));
    if (dependsOnTypesReact(pkgJson)) {
      consumers.push({ name: pkgJson.name ?? dir, dir });
    }
  }

  if (consumers.length === 0) {
    console.error(
      "No React-consuming workspace packages found. Expected at least one package that depends on @types/react.",
    );
    process.exit(1);
  }

  const mismatches: { name: string; version: string; reason: string }[] = [];
  for (const consumer of consumers) {
    try {
      const version = resolveTypesReactVersion(consumer.dir);
      if (version !== pinned) {
        mismatches.push({
          name: consumer.name,
          version,
          reason: `resolves @types/react ${version}, expected pinned ${pinned}`,
        });
      }
    } catch (err) {
      mismatches.push({
        name: consumer.name,
        version: "<unresolved>",
        reason: `could not resolve @types/react: ${(err as Error).message}`,
      });
    }
  }

  if (mismatches.length > 0) {
    console.error(
      `\n✖ @types/react version drift detected (pinned ${pinned} in pnpm-workspace.yaml overrides):\n`,
    );
    for (const m of mismatches) {
      console.error(`  - ${m.name}: ${m.reason}`);
    }
    console.error(
      "\nThis usually means node_modules drifted from pnpm-workspace.yaml.\n" +
        "A plain `pnpm install` will NOT clear a stale hoisted orphan. To fix:\n" +
        "  rm -rf node_modules/@types/react node_modules/@types/react-dom\n" +
        "  pnpm install --force\n" +
        "Then re-run this check. See .agents/memory/types-react-version-unification.md for details.\n",
    );
    process.exit(1);
  }

  console.log(
    `✓ @types/react is unified at ${pinned} across ${consumers.length} React-consuming package(s):`,
  );
  for (const consumer of consumers) {
    console.log(`  - ${consumer.name}`);
  }
}

main();
