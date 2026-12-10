# Next.js 16.5 Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run AllOnFire on `next` 16.5.1, close the advisories that apply to it, and bring the `next-*` agent skills in step.

**Status:** implemented (uncommitted) @ 2026-12-10T19:06:00Z

**Architecture:** A version bump held together by one test that fails when any workspace installs another `next` or `@next/playwright`. `sharp` moves with it in `packages/storage`. The skills come from the `v16.5.1` tag. The four Stages and a Docker smoke test prove the result.

**Tech Stack:** Next.js 16.5.1 (App Router, Cache Components, Turbopack), pnpm 9, Turbo, Vitest, Playwright, Docker (`node:24-alpine`), sharp 0.35.6.

**Spec:** `docs/superpowers/specs/2026-12-10-next-16-5-upgrade-design.md` (the exposure table, one verdict per advisory, is there).

## Global Constraints

- `next` `^16.5.1`, `@next/playwright` `~16.5.1`, `sharp` `^0.35.6`.
- The `next` peer ranges stay `^16.0.0`.
- No commit, ever: the owner reviews and commits. No task has a commit step.
- Upgrade reminders stay on (`experimental.agentUpgrade` unset); the managed blocks in `apps/*/AGENTS.md` are committed with the change.
- No new Next feature is adopted.
- Never edit the text of an upstream skill under `.claude/skills/next-*`: `skills-lock.json` hashes it.
- Check a port before using it; stop only a process this run started; remove the Docker images and containers this run created.

## Review Focus

- An upload encoded by `sharp` 0.35 comes out larger or visibly different, since its lossy AVIF tuning changed: Task 2 records bytes per Image Fixture before and after.
- A URL no page owns stops answering 404 (16.4 changed status codes in prerenders): Task 6, smoke.
- A share image comes out empty or fails (16.4 hardened `next/og`'s SVG): Task 6, smoke.
- The image optimizer fails on Alpine with the new `sharp`: Task 6, smoke.
- An installed App keeps no Offline page because the build's chunks changed (minify before chunking): Task 6, `pnpm e2e` (`pwaSuite`).

## Release notes mapped (v16.3.7 to v16.5.1)

| Change | In this repo | Handled by |
|---|---|---|
| Security releases 16.3.8, 16.4.1, 16.4.5 | See the spec's table | Task 1 |
| `next dev` syncs the managed blocks in `AGENTS.md`; a second one for upgrade reminders (`experimental.agentUpgrade`, default `security`; `true` removed) | `apps/back-office/AGENTS.md:1`, `apps/laura/AGENTS.md:1` | Task 3 |
| Strict route matching on by default; unmatched pages and slots fail the build | No parallel or intercepting route under `apps/*/src/app` | Task 6, build |
| `unstable_navigation()` and `unstable_prefetch()` lose the prefix; `ensureStatic` stable | Unused. `unstable_doesMiddlewareMatch` keeps its name: `packages/core/src/features/next/i18n/tests/proxy-matcher-suite.ts:1` | Task 6, test |
| `experimental.lockDistDir` removed; `next/image-optimizer-transform` moved under `next/experimental` | Neither used | none |
| `next/og` SVG serialization hardened | `packages/core/src/features/next/metadata/components/mark-image.tsx:23`, `packages/ui/src/features/image/utils/aof-app-images.tsx:80` | Task 6, smoke |
| Status codes preserved while prerendering; prerenders no longer change the foreground status | `apps/*/src/app/[locale]/[...rest]/page.tsx`, the 404 rule in `docs/guides/next-apps.md` | Task 5 and 6 |
| `next/image`: non-2xx internal responses refused, internal redirects followed, LCP and distortion warnings, AVIF re-enabled, upstream cache age capped | `packages/ui/src/shared/components/aof-image.tsx:5`, `packages/auth/src/features/next/utils/with-provider-pictures.ts:20` | Task 6 |
| Route handler responses compressed when not already | `apps/*/src/app/{logo,launch,manifest-icon}` | Task 6, smoke |
| Durable `use cache` entries on by default | Nothing: it takes a durable cache handler, and none is configured | none |
| The testing API needs Cache Components, set at build and at start | `packages/core/src/features/next/config/utils/aof-create-next-config.ts:74` | Task 6, e2e |
| `next build` fails early under `NODE_ENV=development` | Docker sets no `NODE_ENV` in the builder (`docker/Dockerfile`) | Task 6, build |
| `typegen` drops stale `.next/dev/types`; `cacheLife` types merge into `next/cache` | `check-types` in `apps/*/package.json` | Task 6, static |
| Metadata routes: static prerender restored for dynamic routes, resolution per parallel route | `apps/*/src/app/{icon,apple-icon,manifest,robots}.*`, `[locale]/opengraph-image.tsx:12` | Task 6, smoke |
| Unknown Server Action answers a client error | Every `"use server"` file | none: a reload fixes a stale tab, as before |
| Turbopack GC and minify before chunking on by default | `dev` on exFAT; `pwa:build` over the chunks | Task 3 (`next dev`), Task 6 |
| React vendored build upgraded; `useSearchParams` bailout through `ReactDOM.browser` | nuqs readers | Task 6, e2e |
| Instrumentation and middleware spans join one trace | `packages/core/src/features/next/instrumentation` | none: telemetry only |
| `sharp` `^0.35.6` and `@next/safe-image-optimization` as dependencies | lockfile | Task 1, Task 6 |
| `proxy.ts` no longer loads the page runtime; Node 20.9 floor | `apps/*/src/proxy.ts`; Node 24 | none |
| `useOffline`, `partialPrefetching`, `instant`, root params: no breaking change | `aof-create-next-config.ts:73`, `:108`; `apps/*/src/features/i18n/request.ts:3` | Task 6 |

---

### Task 1: One Next version, at 16.5.1

**Files:**
- Test: `packages/core/src/features/next/tests/peer-versions.test.ts`
- Modify: `apps/back-office/package.json`, `apps/laura/package.json`, `packages/{auth,core,storage,ui}/package.json`, `pnpm-lock.yaml`

**Interfaces:**
- Consumes: the file's `manifest(dir)` and `core`; `REPO.APPS`, `REPO.PACKAGES`.
- Produces: nothing other tasks call.

- [x] **Step 1: Write the failing test** in `peer-versions.test.ts`, a second `describe("One Next version")`. Workspaces are the folders of `REPO.APPS` and `REPO.PACKAGES` whose name does not start with `.` (the exFAT sidecars). `installed(dir, name)` reads `node_modules/<name>/package.json` with `parseJsonWith` and a file-local `z.object({ version: z.string() })`, or gives `undefined` when the file is absent. The two names are a file-local `["next", "@next/playwright"] as const`.

```ts
it.each(installedCases)("%s installs %s at core's next version", (dir, name) => {
  expect(installed(dir, name)).toBe(installed(coreDir, "next"));
});

it.each(declaredCases)("%s declares next at core's range", (dir) => {
  const { dependencies, devDependencies } = manifest(dir);
  expect(dependencies.next ?? devDependencies.next).toBe(
    core.devDependencies.next
  );
});
```

`installedCases` is every (workspace, name) pair that has the package installed; `declaredCases` every workspace whose `dependencies` or `devDependencies` name `next`. As the file's first `describe` does, one `it` asserts both lists are not empty, so a wrong path cannot pass with no case.

- [x] **Step 2: Run it and see it fail**

Run: `pnpm --filter @allonfire/core exec vitest run src/features/next/tests/peer-versions.test.ts`
Expected: FAIL for `@next/playwright` in both Apps (`16.3.8` against `16.3.6`).

- [x] **Step 3: Bump.** Set `next` to `^16.5.1` in the six manifests' `devDependencies` or `dependencies`, and `@next/playwright` to `~16.5.1` in both Apps. Run `pnpm install`.

- [x] **Step 4: See it pass, and the lockfile hold**

Run: `pnpm --filter @allonfire/core exec vitest run src/features/next/tests/peer-versions.test.ts`
Expected: PASS
Run: `pnpm install --frozen-lockfile`
Expected: exit 0
Run: `grep -nE "^  '?(next|@next/playwright)@" pnpm-lock.yaml` (pnpm quotes a scoped key)
Expected: lines for both names, each only `16.5.1`.

### Task 2: sharp 0.35.6 in storage

**Files:**
- Modify: `packages/storage/package.json:50`, `pnpm-lock.yaml`, `packages/database/src/features/seed/fixtures/images.ts` (only if the bytes or blurs change)

**Interfaces:**
- Consumes: Task 1's lockfile.
- Produces: one `sharp` 0.35.6 for `storage` and `next`.

- [x] **Step 1: Record today's output** before the bump. Run `pnpm --filter @allonfire/storage exec tsx src/features/image/fixtures/scripts/describe-fixtures.ts` and keep its output in the scratchpad.
- [x] **Step 2: Bump** `sharp` to `^0.35.6`, run `pnpm install`, then `pnpm install --frozen-lockfile`.
- [x] **Step 3: Compare.** Run the script again and write bytes and size per Fixture, before and after, in the Implementation Log below. Width and height must be equal; a byte change is expected (sharp 0.35 tunes AVIF differently), and one over 25% is raised with the owner. Copy the new `bytes` and `blurDataUrl` into `FIXTURE.IMAGE` in `packages/database/src/features/seed/fixtures/images.ts`, as that file's comment and storage's README say.
- [x] **Step 4: Check the APIs 0.35 broke** are unused: `git grep -nE "failOnError|paletteBitDepth|jp2k" -- apps packages` finds nothing.
- [x] **Step 5: Run storage's tests**

Run: `pnpm test:services && pnpm --filter @allonfire/storage test`
Expected: PASS
Run: `node -p 'require("sharp").versions.rsvg'` in `packages/storage`
Expected: `2.63.2` or later.

### Task 3: Agent instruction blocks

**Files:**
- Modify: `apps/back-office/AGENTS.md`, `apps/laura/AGENTS.md`

**Interfaces:**
- Consumes: Task 1's install.
- Produces: both files holding the 16.5.1 blocks.

- [x] **Step 1: Let `next dev` write them.** For each App: `find apps/<app>/.next -name '._*' -delete` (what the `dev` script does first, on exFAT), then, on a port nothing listens on, run `pnpm --filter @allonfire/<app> exec next dev --port <free port>` in the background until it logs `Ready`, then stop that process. Keep the log. If that App's dev server is already running, Next refuses a second one on the same `.next/dev`: ask the owner, never stop theirs.
- [x] **Step 2: Check the diff.** `git status --short` shows the two `AGENTS.md` and no other file this step wrote (restore a rewritten `next-env.d.ts` or `tsconfig.json` unless the build needs it, and record which). Each `AGENTS.md` holds `BEGIN:nextjs-agent-rules` and `BEGIN:nextjs-agent-upgrade`, no `nextjs-agent-feedback`.
- [x] **Step 3: Read the dev log** for new warnings or errors from 16.5.1 (deprecations, Partial Prefetching, `instant`, Turbopack cache on exFAT). Fix what is ours, record the rest.

### Task 4: The next-* skills

**Files:**
- Modify: `.claude/skills/next-{dev-loop,cache-components-adoption,cache-components-optimizer,partial-prefetching-adoption,partial-prefetching-optimizer}/`, `skills-lock.json`, `docs/guides/tooling.md` (Framework skills)
- Create: `.claude/skills/next-bundle-optimizer/`, `.claude/skills/next-performance/`

**Interfaces:**
- Consumes: nothing.
- Produces: seven `next-*` skills at `ref` `v16.5.1`.

- [x] **Step 1: Keep a copy** of today's five skills in the scratchpad, for the comparison.
- [x] **Step 2: Install from the tag** with the CLI version that writes this lock's format (1.10 rewrites it as version 2 and empties the other skills' hashes):

```bash
npx --yes skills@1.7.6 add 'vercel/next.js#v16.5.1' -a claude-code -y \
  -s next-dev-loop next-cache-components-adoption next-cache-components-optimizer \
  next-partial-prefetching-adoption next-partial-prefetching-optimizer \
  next-bundle-optimizer next-performance
find .claude -name '._*' -delete
```

- [x] **Step 3: Check the lock**: still `"version": 1`; only the seven `next-*` entries differ, each with `"ref": "v16.5.1"`; `.agents/skills` is still a symlink.
- [x] **Step 4: Check a restore gives the same files.** In a scratchpad copy of the new `skills-lock.json`, run `npx --yes skills@1.7.6 experimental_install` and `diff -r` each `next-*` folder against the repo's: no difference.
- [x] **Step 5: Compare old and new text** and write what changed per skill in the Implementation Log, including any step that does not match this repo (`next-apps.md`, `testing.md`).
- [x] **Step 6: Update `docs/guides/tooling.md`**: add the two skills to the Next.js line; change the restore command to `npx skills@1.7.6 experimental_install` (an unpinned restore migrates this lock to version 2); say the `next-*` skills are taken from the tag of the installed `next` with the command of step 2.

### Task 5: Docs against 16.5.1

**Files:**
- Modify (only where a statement is now wrong): `docs/guides/{next-apps,testing,tooling}.md`, doc comments in `packages/core/src/features/next/`

**Interfaces:**
- Consumes: the bundled docs in `packages/core/node_modules/next/dist/docs/`.
- Produces: guides that describe 16.5.1.

- [x] **Step 1: Read the bundled page of every API the repo uses**: `use cache`, `use cache: private`, `cacheLife`, `cacheTag`, `updateTag`, `cacheComponents`, `partialPrefetching`, `instant`, `<Link prefetch>`, `next/root-params`, `proxy.ts`, `useOffline`, `ImageResponse`, `next/image` and `images`, the metadata file conventions, `headers`, `rewrites`, `serverActions`, `proxyClientMaxBodySize`, `exposeTestingApiInProductionBuild`, `instrumentation`, `typedRoutes`, `logging`.
- [x] **Step 2: For each rule in `next-apps.md` that states a Next behaviour** (the 5 minute and 30 second `stale` floors, the 404 shell, `loading.tsx` and 404s, metadata routes the proxy skips, `<Activity>`), confirm it against those pages. Correct what changed, citing the page in the Implementation Log; use Context7 `/vercel/next.js` where the bundled docs are silent.

### Task 6: Gates and Docker

**Files:**
- Modify: this plan (results), and whatever a gate turns up.

- [x] **Step 1:** `pnpm static` — exit 0.
- [x] **Step 2:** `pnpm test` — exit 0.
- [x] **Step 3:** `pnpm e2e` — exit 0; note any test that passed only on retry.
- [x] **Step 4:** `next build` reads no `.env.development`, so export the public addresses first: `set -a; . apps/back-office/.env.development; set +a; pnpm build` (the `AUTH_*` values are not read at build). Exit 0; keep the route table and every new warning.
- [x] **Step 5: Build the three images** as `deploy.yml` does, with the Local values of the four addresses:

```bash
common="-f docker/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:3300 --build-arg LAURA_URL=http://localhost:3200"
docker build $=common --build-arg APP_NAME=laura -t aof-upgrade-smoke-laura .
docker build $=common --build-arg APP_NAME=back-office --build-arg BACK_OFFICE_URL=http://localhost:3400 -t aof-upgrade-smoke-back-office .
docker build -f docker/Dockerfile --build-arg APP_NAME=api --target node-runner -t aof-upgrade-smoke-api .
```
- [x] **Step 6: Smoke each Next image.** Run it on a free port with the same `NEXT_PUBLIC_API_URL`, `LAURA_URL` and (Back Office) `BACK_OFFICE_URL` as at build, plus `API_URL=http://api.invalid`, `API_AUTH_URL=http://api.invalid/v1/auth` and the `AUTH_APP` value of that App's `.env.example`, and expect:
  - `GET /` answers 200 or the sign-in redirect;
  - `GET /nope` and `GET /nope.png` answer 404;
  - `GET /opengraph-image` (the path the page's `og:image` names) answers 200 `image/png`;
  - `GET /manifest.webmanifest` answers 200, and `/_next/image?url=<one of its icons>&w=64&q=75` answers 200;
  - no response carries `x-middleware-set-cookie`;
  - the logs hold no error.
- [x] **Step 7: Smoke the API image:** in `/app/packages/storage`, `node -p 'require("sharp").versions'` prints `sharp: '0.35.6'`.
- [x] **Step 8: Remove** the containers and `aof-upgrade-smoke-*` images, and write each result in the Implementation Log.

## Documentation checked

- `AGENTS.md` — applied: bundled docs first (task 5), tests first with the module tag, core's JSON helpers in the new test (task 1)
  > Next.js: read `packages/core/node_modules/next/dist/docs/` first (it matches the installed `next`), then Context7
  > Tests first. A test file's first line is `// @module-tag unit` or `// @module-tag integration`
  > `JSON.parse/stringify`, `localStorage`/`sessionStorage`: use core's helpers.
- `CLAUDE.md` — applied: it only imports `AGENTS.md`
  > @AGENTS.md
- `CONTEXT.md` — applied: Stage and Deploy unit, the words task 6 uses
  > One named group of checks a change must pass: static, test, e2e or build.
  > One thing Production runs that ships on its own: the API, an App, or the database migration.
- `docs/guides/testing.md` — applied: the test extends the feature's `tests/`; core's Turbo inputs already name the manifests and the lockfile (task 1); e2e alone sets the testing API (task 6)
  > A package test that reads a repo file outside its package lists that file in the package's turbo `test` inputs.
  > Only the e2e build sets `CONFIG_E2E_TESTING_API`
- `docs/guides/conventions.md` — applied: the new test reads manifests through `parseJsonWith`, paths from `REPO`, a file-local schema (task 1)
  > A path to the repo root or another package comes from config's `REPO`
  > Never call `JSON.parse` / `JSON.stringify` directly.
- `docs/guides/code-style.md` — applied: no `biome-ignore`, no cast (task 1)
  > Never add a `biome-ignore`: restructure until the rule passes
- `docs/guides/package-layout.md` — applied: dependency ranges change, no package `version` (task 1)
  > A package's `package.json` `version` is never edited by hand: only a Release moves it
- `docs/guides/tooling.md` — applied: skills stay pinned in the lock and the guide lists them; exFAT sidecars skipped (tasks 1, 4)
  > Pinned in `skills-lock.json`, restored with `npx skills@1.7.6 experimental_install`
  > a Next app's `dev` and `build` scripts delete `._*` under `.next` before starting
- `docs/guides/next-apps.md` — applied: its Next behaviour statements are re-checked (task 5); no page that reads or writes the API changes, so the data checklist has no point to name
  > `stale` never under 5 minutes, and `staleTime: "static"` on the client query
  > no `loading.tsx` under `[locale]`: above the catch-all it turns every 404 into a 200
- `docs/guides/deployment.md` — applied: the images are built as `deploy.yml` builds them; a lockfile change redeploys what resolves it (task 6)
  > `.github/workflows/deploy.yml` builds only the affected Deploy units on a push to `prod`
- `docs/guides/images.md` — applied: stored AVIF output is compared across the `sharp` bump (task 2)
  > The API stores each picture as AVIF at `IMAGE.FORMAT.QUALITY`, upright, without metadata
- `docs/guides/writing.md` — applied: guides change only where a statement is wrong (tasks 4, 5)
  > Guides hold only what lives nowhere else; for the rest, one pointer line to the source.
- `packages/storage/README.md` — applied: the Fixture description command (task 2)
  > sizes and blur of each Fixture file
- `docs/adr/0012-next-scaffolding-lives-in-utils.md` — applied: the version test joins `peer-versions.test.ts` (task 1)
  > fails when an App on the scaffolding declares a peer at a range other than utils'.
- `docs/adr/0018-ci-builds-images-dokploy-runs-them.md` — applied: Docker images are the delivery, so they are built and run (task 6)
  > builds only those images, pushes them to GHCR
- `docs/adr/0023-apps-are-pwas-in-browser-display.md` — applied: the offline precache is proven by `pwaSuite` after the chunking change (task 6)
  > The worker caches no page and no data
- `docs/adr/0025-apps-install-in-standalone-display.md` — applied: the manifest is smoke-tested (task 6)
  > Every App's manifest says `display: "standalone"`
- `docs/adr/0027-an-image-is-public-or-private-and-served-through-signed-links.md` — applied: the optimizer smoke test uses a local icon, never a stored picture (task 6)
  > Next's own optimizer is not used for stored pictures
- `docs/adr/0028-pages-prefetch-their-data-and-a-user-save-is-version-checked.md` — applied: prefetching is verified on the production build (task 6)
  > Navigation is verified only against a production build (`instant()` tests)
- `apps/back-office/AGENTS.md` — applied: the managed block is Next's to write, so `next dev` rewrites it (task 3)
  > This block is written and re-added by `next dev`
- `apps/laura/AGENTS.md` — applied: same, for Laura (task 3)
  > This block is written and re-added by `next dev`
- `apps/back-office/CLAUDE.md` — applied: it only imports its `AGENTS.md`, which stays so
  > @AGENTS.md
- `apps/laura/CLAUDE.md` — applied: same, for Laura
  > @AGENTS.md
- `packages/core/README.md` — applied: the Next config and `parseJsonWith` live in core (tasks 1, 5)
  > read or write JSON, or walk an object, with types
- `docs/guides/database.md` — applied: only Fixture figures change, no schema, changeset or seed row (task 2)
  > go only into the Test template
- `packages/database/README.md` — applied: the Fixtures keep their one home (task 2)
  > sign in or point at an Image in a test
- Not applicable: `packages/auth/README.md`, `packages/ui/README.md` — how to use each package; only the `next` dev range in their manifests moved, and neither states a Next version
- Not applicable: `apps/laura/README.md` — how to run Laura and its map, neither of which this change moves
- Not applicable: `docs/adr/0001-standalone-http-api.md`, `docs/adr/0002-project-scoped-redis.md`, `docs/adr/0003-backend-named-api.md`, `docs/adr/0004-rest-openapi-hc-client.md`, `docs/adr/0005-dokploy-delivery-no-iac.md`, `docs/adr/0006-self-hosted-observability.md`, `docs/adr/0007-one-postgres-schema-per-app.md`, `docs/adr/0008-liquibase-owns-the-changelog.md`, `docs/adr/0009-auth-runs-in-the-api-sessions-in-postgres.md`, `docs/adr/0010-shadcn-generated-aof-components-on-top.md`, `docs/adr/0011-designs-and-screens-live-in-the-design-package.md`, `docs/adr/0013-images-live-in-a-shared-image-schema.md`, `docs/adr/0014-pages-are-built-in-their-app.md`, `docs/adr/0015-http-modules-ship-as-packages-and-throw-coded-errors.md` — no API, data, design or page work in this change
- Not applicable: `docs/adr/0016-packages-are-concepts-with-adapter-folders.md`, `docs/adr/0017-forms-run-on-tanstack-form.md`, `docs/adr/0019-roles-are-per-app-memberships.md`, `docs/adr/0020-an-image-is-in-one-or-more-apps.md`, `docs/adr/0021-dev-apps-reach-devices-as-tailscale-services.md`, `docs/adr/0022-the-design-package-holds-no-components.md`, `docs/adr/0024-the-signed-in-frame-is-static-and-each-page-gates-itself.md`, `docs/adr/0026-a-list-filters-in-one-search-param.md`, `docs/adr/0029-each-service-type-has-its-own-provider-and-usage-tables.md`, `docs/adr/0030-mail-quota-is-read-from-the-provider.md` — no package move, role, list, form or service changes
- Not applicable: `docs/adr/0031-a-lists-sort-and-view-are-params-of-their-own.md`, `docs/adr/0032-laura-admits-no-viewer.md`, `docs/adr/0033-the-app-scaffold-lives-in-packages.md`, `docs/adr/0034-an-apps-data-about-a-user-lives-in-its-profile.md`, `docs/adr/0035-api-routes-are-grouped-by-who-calls-them.md`, `docs/adr/0036-a-picture-leaves-the-apps-only-as-an-export.md` — no list, role, route, profile or export changes
- Not applicable: `docs/agents/domain.md`, `docs/agents/issue-tracker.md`, `docs/agents/triage-labels.md` — no issue or domain-doc work
- Not applicable: `docs/guides/api.md`, `docs/guides/back-office.md`, `docs/guides/design-system.md`, `docs/guides/forms.md`, `docs/guides/laura.md`, `docs/guides/local.md`, `docs/guides/safari.md` — no endpoint, schema, component, form or page changes
- Not applicable: `docs/guides/vps.md`, `docs/guides/vps-agent.md`, `docs/guides/vps-backups.md`, `docs/guides/vps-other-apps.md`, `docs/guides/vps-security.md`, `docs/guides/vps-workflow.md` — no server work: nothing is deployed from this branch

## Compliance review

Reviewer: fresh subagent

- [x] Task 6 `pnpm build` had no public addresses; deployment.md, "The Back Office's build needs `BACK_OFFICE_URL`"; fixed
- [x] Docker build args and runtime values were elided; deployment.md, "the same value at runtime"; fixed
- [x] `exec next dev` skipped the exFAT sidecar cleanup; tooling.md, "`dev` and `build` scripts delete `._*` under `.next`"; fixed
- [x] The lockfile grep missed pnpm's quoted `'@next/playwright@…'` keys; fixed
- [x] Seed Image Fixtures left stale by the sharp bump; `images.ts` comment and storage README; fixed
- [x] The guide's unpinned restore command would migrate the lock; tooling.md, "restored with `npx skills experimental_install`"; fixed
- [x] The new test had no empty-list guard, unlike its file's first `describe`; fixed

Second pass, a fresh subagent on the finished diff:

- [x] `tooling.md` named the bundled docs folders with their old number prefixes; tooling.md, "They match the exact `next` in the lockfile"; fixed
- [x] The log gave no per-Fixture figures and said stored files were unchanged; this plan, Task 2 Step 3; fixed (table in the log, the -26% goes to the owner)
- [x] Two comments named `iq` as sharp's default, which is `auto`; fixed
- [x] `tooling.md` described the `next-*` skills without the two new ones; fixed
- [x] `peer-versions.test.ts` built core's folder twice; fixed

## Implementation Log

(Filled by `/iso-write`.)

### Task 1 to 3 results

- Red before the bump: the two Apps' `@next/playwright` was 16.3.8 against `next` 16.3.6 (2 failed, 32 passed). After it: 34/34, `pnpm install --frozen-lockfile` clean, one `next` and one `@next/playwright` in the lock, both 16.5.1.
- `sharp` 0.34.5 and 0.35.6 were both in the lock before; only 0.35.6 after (libvips 8.18.8). 0.35 changes the AVIF tuning default (`auto`): on six real photos it stored from 24% less to 51% more than before, so `IMAGE.FORMAT.TUNE = "ssim"` is set, which stays within 0 to 2% less on the same photos. The small synthetic Fixtures still moved, and were regenerated (width and height unchanged):

| Fixture | 0.34.5 bytes | 0.35.6 bytes | Change |
|---|---|---|---|
| `graphic.png` | 3141 | 2325 | -26% (over the 25% line: raised with the owner in the final report) |
| `photo.avif` | 2025 | 1869 | -8% |
| `photo.jpg` | 3180 | 2928 | -8% |
| `photo.webp` | 3096 | 3017 | -3% |
| `colors-no-alpha.heic` | 645 | 645 | 0% |
- `next dev` 16.5.1 on both Apps (ports 3291, 3292): ready with no warning; `/sign-in` 200, `/nope` 404, `/opengraph-image` 200, manifest 200. It rewrote the two Apps' `AGENTS.md` only.

### Task 4: what changed per skill

- `next-dev-loop`: the browser is headless unless the user asks to see the page or must log in; use the Navigation Inspector or `instant()` to inspect prefetched UI; give production tests ports of their own. Does not match this machine: it needs the `agent-browser` CLI, which is not installed (the old text needed it too).
- `next-cache-components-adoption`: offline docs paths lost their number prefixes and the error pages are now bundled; the proof of a static shell is a paused navigation, not a throttled one.
- `next-cache-components-optimizer`: largely rewritten. It now requires Cache Components already on, defers the patterns to the bundled "Optimizing the static shell" guide, and its two `reference/` pattern files are gone (no repo document pointed at them). It allows iterating on the dev server and confirms on a production build, which agrees with ADR 0028.
- `next-partial-prefetching-adoption` and `-optimizer`: `navigation()` and `prefetch()` without `unstable_`; tests keep the real `Link` and `href` through redirects and assert each suspended region.
- `next-bundle-optimizer` (new): analyzes client bundles from the Turbopack graph. `next-performance` (new): routes a vague "it is slow" to request insights or the bundle skill.
- The upstream "Next.js 16.3+" floors stay true for 16.5.1; the text is hashed and was not edited.
- Restore check: `experimental_install` with 1.7.6 gives byte-identical `next-*` folders. It also refreshes the unpinned `shadcn` and `vercel-*` hashes because their upstreams moved; the repo's lock was not touched by that run.

### Task 5: docs against 16.5.1

No guide or doc comment is wrong on 16.5.1, so none changed in this task. Context7 was not needed: the bundled pages answered every point.

- `stale` floors: `functions/cacheLife.md` (Prerendering behavior) and `directives/use-cache-private.md`: under 30 s out of prerenders, under 5 min out of the App Shell.
- `<Activity>`: `config/next-config-js/cacheComponents.md` (Navigation with Activity), `guides/preserving-ui-state.md`.
- 404 status and `loading.tsx`: `file-conventions/loading.md` (Status codes): a shell sent first fixes 200. The repo's own claim (404 for unknown paths, no `loading.tsx` under `[locale]`) is held by `head-suite.ts`, run in task 6.
- `next/root-params` not in Server Actions or Route Handlers: `functions/next-root-params.md`, matching `redirect-to.ts`.
- `useOffline` and `exposeTestingApiInProductionBuild` stay experimental under the same names; `partialPrefetching`, `typedRoutes`, `logging.browserToTerminal`, `proxyClientMaxBodySize`, `serverActions` keep their keys.
- The image cache still serves a folder's first file (`server/image-optimizer.js`), so the macOS disk cache stays off.
- New in 16.5 and not adopted: the `ensureStatic` segment config.

### Task 6: gates and Docker

- `pnpm static`: exit 0, again after the review fixes.
- `pnpm test`: exit 0, 534 test files. The two edited test files re-run after the review fixes: 13/13 and 34/34.
- `pnpm e2e`: exit 0. Browser: UI 708 passed (32 skipped), Back Office 591 (9), Laura 579 (5). Playwright: Back Office 638 passed, Laura 353 passed (3 skipped). No test passed only on retry.
- `pnpm build`: exit 0, no warning and no upgrade reminder.
- Docker: the three images built. Both Next images: `/` 307 to `/sign-in`, `/sign-in` and `/it/sign-in` 200, `/nope` and `/nope.png` 404 (the `__next_error__` shell), `/opengraph-image` 200 `image/png`, manifest 200, `/_next/image` of its icon 200, no `x-middleware-set-cookie`, logs without errors. API image: `sharp` 0.35.6, libvips 8.18.8.
- Removed: the two smoke containers and the three `aof-upgrade-smoke-*` images. Kept: Docker's build cache.

### Finish

- Implemented: 2026-12-10T20:06:16+0100
- Workspace: fresh-branch — chore/next-16-5
- Committed: no — awaiting user review
