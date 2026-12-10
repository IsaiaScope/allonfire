// @module-tag unit

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { REPO } from "@allonfire/config/local/repo";
import { z } from "zod";
import { parseJsonWith } from "../../../shared/utils/json";
import { objectKeys } from "../../../shared/utils/object";
import { APPS, scaffoldedApps } from "./scaffolded-apps";

// core is a symlinked workspace package: src/features/next/* resolves React
// Query, next-intl, next-themes and nuqs from core's own devDependencies, not
// from the App's. Two versions would mean two React contexts ("No QueryClient
// set"), so every App on the scaffolding declares each peer at core's exact range.
const manifestSchema = z.object({
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
  peerDependencies: z.record(z.string(), z.string()).default({}),
});

const manifest = (dir: URL) =>
  parseJsonWith(
    readFileSync(new URL("package.json", dir), "utf8"),
    manifestSchema
  );

const coreDir = pathToFileURL(`${REPO.PACKAGES}/core/`);

const core = manifest(coreDir);

const scaffolded = scaffoldedApps();

const cases = scaffolded.flatMap((app) =>
  objectKeys(core.peerDependencies).map((peer) => [app, peer] as const)
);

describe("App scaffolding peers", () => {
  it("finds at least one App on the scaffolding", () => {
    expect(scaffolded.length).toBeGreaterThan(0);
  });

  it.each(cases)("%s declares %s at core's range", (app, peer) => {
    const { dependencies, devDependencies } = manifest(
      new URL(`${app}/`, APPS)
    );
    expect(dependencies[peer] ?? devDependencies[peer]).toBe(
      core.devDependencies[peer]
    );
  });
});

// A workspace left on its own `next` (or an `@next/playwright` that moved on
// without it) builds and tests against another release than the one that ships,
// and misses its security fixes: every installed copy is core's.
const NEXT_PACKAGES = ["next", "@next/playwright"] as const;

const installedSchema = z.object({ version: z.string() });

/** The version a workspace resolves `name` to; none when it does not use it. */
const installed = (dir: URL, name: string) => {
  const file = new URL(`node_modules/${name}/package.json`, dir);
  return existsSync(file)
    ? parseJsonWith(readFileSync(file, "utf8"), installedSchema).version
    : undefined;
};

const workspaces = [REPO.APPS, REPO.PACKAGES].flatMap((root) =>
  readdirSync(root)
    .filter((name) => !name.startsWith("."))
    .map((name) => ({ dir: pathToFileURL(`${root}/${name}/`), name }))
);

const installedCases = workspaces.flatMap(({ dir, name }) =>
  NEXT_PACKAGES.filter((pkg) => installed(dir, pkg) !== undefined).map(
    (pkg) => [name, pkg, dir] as const
  )
);

const declaredCases = workspaces.flatMap(({ dir, name }) => {
  if (!existsSync(new URL("package.json", dir))) {
    return [];
  }
  const { dependencies, devDependencies } = manifest(dir);
  const range = dependencies.next ?? devDependencies.next;
  return range === undefined ? [] : [[name, range] as const];
});

describe("One Next version", () => {
  it("finds the workspaces that use Next", () => {
    expect(installedCases.length).toBeGreaterThan(0);
    expect(declaredCases.length).toBeGreaterThan(0);
  });

  it.each(installedCases)(
    "%s installs %s at core's next version",
    (_workspace, pkg, dir) => {
      expect(installed(dir, pkg)).toBe(installed(coreDir, "next"));
    }
  );

  it.each(declaredCases)(
    "%s declares next at core's range",
    (_workspace, range) => {
      expect(range).toBe(core.devDependencies.next);
    }
  );
});
