import { createRequire } from "node:module";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

/**
 * Guard against version drift for the dependencies the workspace intentionally
 * unifies on a single exact version.
 *
 * Some deps must resolve to exactly one version across the whole tree:
 *   - `react` / `react-dom`   — pinned to an exact version in the catalog
 *                               (expo requires the exact version).
 *   - `@types/react`          — pinned via the `overrides` section.
 *   - `@types/react-dom`      — pinned (only enforced if it resolves to an
 *                               exact version, otherwise skipped).
 *
 * When `node_modules` drifts from these pins (e.g. a stale hoisted copy
 * survives a catalog/override change without a reinstall), a consuming package
 * can silently resolve a *different* version than the rest of the tree. That
 * surfaces much later as a confusing runtime crash or a `bigint`/`ReactNode`
 * JSX type error instead of a clear dependency problem.
 *
 * This script resolves each unified dependency from every workspace package
 * that declares it and fails fast if any of them resolves a version other than
 * the pin.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Dependencies the workspace unifies on a single exact version. `@types/react`
// is pinned via `overrides`; the rest via the `catalog`. We look in both
// sources for each one (overrides take precedence over the catalog).
const UNIFIED_DEPENDENCIES = [
  "react",
  "react-dom",
  "@types/react",
  "@types/react-dom",
] as const;

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
] as const;

function readJson(path: string): any {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readWorkspace(): any {
  const workspacePath = join(ROOT, "pnpm-workspace.yaml");
  return parseYaml(readFileSync(workspacePath, "utf8")) ?? {};
}

/**
 * An exact version has no range operators / wildcards. We only enforce
 * dependencies whose pin is exact — a range pin (e.g. `^19.2.0`) has no single
 * "correct" resolved version to compare against.
 */
function isExactVersion(spec: string): boolean {
  return /^\d+\.\d+\.\d+(?:[-+].+)?$/.test(spec.trim());
}

/**
 * Resolve the pinned spec for a dependency from the workspace config.
 * `overrides` wins over `catalog` because that is pnpm's resolution precedence.
 */
function getPinnedSpec(
  workspace: any,
  dep: string,
): { spec: string; source: "overrides" | "catalog" } | undefined {
  const override = workspace?.overrides?.[dep];
  if (typeof override === "string" && override.trim() !== "") {
    return { spec: override.trim(), source: "overrides" };
  }
  const catalog = workspace?.catalog?.[dep];
  if (typeof catalog === "string" && catalog.trim() !== "") {
    return { spec: catalog.trim(), source: "catalog" };
  }
  return undefined;
}

function getWorkspacePackageDirs(workspace: any): string[] {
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

function dependsOn(pkgJson: any, dep: string): boolean {
  for (const field of DEPENDENCY_FIELDS) {
    if (pkgJson?.[field]?.[dep]) return true;
  }
  return false;
}

function resolveVersion(packageDir: string, dep: string): string {
  const require = createRequire(join(packageDir, "package.json"));
  const resolved = require.resolve(`${dep}/package.json`);
  return readJson(resolved).version as string;
}

type Pkg = { name: string; dir: string; json: any };

function checkDependency(
  workspace: any,
  packages: Pkg[],
  dep: string,
): { ok: boolean; failed: boolean; lines: string[] } {
  const pin = getPinnedSpec(workspace, dep);
  if (!pin) {
    return {
      ok: false,
      failed: false,
      lines: [`• ${dep}: no pin found in overrides or catalog — skipping`],
    };
  }
  if (!isExactVersion(pin.spec)) {
    return {
      ok: false,
      failed: false,
      lines: [
        `• ${dep}: pinned as a range (${pin.spec} via ${pin.source}) — skipping (no single version to enforce)`,
      ],
    };
  }

  const consumers = packages.filter((p) => dependsOn(p.json, dep));
  if (consumers.length === 0) {
    return {
      ok: false,
      failed: false,
      lines: [`• ${dep}: no consuming packages — skipping`],
    };
  }

  const mismatches: { name: string; reason: string }[] = [];
  for (const consumer of consumers) {
    try {
      const version = resolveVersion(consumer.dir, dep);
      if (version !== pin.spec) {
        mismatches.push({
          name: consumer.name,
          reason: `resolves ${dep} ${version}, expected pinned ${pin.spec}`,
        });
      }
    } catch (err) {
      mismatches.push({
        name: consumer.name,
        reason: `could not resolve ${dep}: ${(err as Error).message}`,
      });
    }
  }

  if (mismatches.length > 0) {
    const lines = [
      `✖ ${dep} version drift detected (pinned ${pin.spec} in pnpm-workspace.yaml ${pin.source}):`,
    ];
    for (const m of mismatches) lines.push(`    - ${m.name}: ${m.reason}`);
    return { ok: false, failed: true, lines };
  }

  return {
    ok: true,
    failed: false,
    lines: [
      `✓ ${dep} unified at ${pin.spec} across ${consumers.length} consuming package(s)`,
    ],
  };
}

function main(): void {
  const workspace = readWorkspace();
  const dirs = getWorkspacePackageDirs(workspace);

  const packages: Pkg[] = dirs.map((dir) => {
    const json = readJson(join(dir, "package.json"));
    return { name: json.name ?? dir, dir, json };
  });

  let anyFailed = false;
  let anyChecked = false;
  const output: string[] = [];

  for (const dep of UNIFIED_DEPENDENCIES) {
    const result = checkDependency(workspace, packages, dep);
    output.push(...result.lines);
    if (result.failed) anyFailed = true;
    if (result.ok) anyChecked = true;
  }

  console.log(output.join("\n"));

  if (anyFailed) {
    console.error(
      "\nThis usually means node_modules drifted from pnpm-workspace.yaml.\n" +
        "A plain `pnpm install` will NOT clear a stale hoisted orphan. To fix:\n" +
        "  rm -rf node_modules/@types/react node_modules/@types/react-dom \\\n" +
        "         node_modules/react node_modules/react-dom\n" +
        "  pnpm install --force\n" +
        "Then re-run this check. See .agents/memory/types-react-version-unification.md for details.\n",
    );
    process.exit(1);
  }

  if (!anyChecked) {
    console.error(
      "\nNo unified dependencies were actually verified. Expected at least one " +
        "exact-pinned dependency with consuming packages.",
    );
    process.exit(1);
  }
}

main();
