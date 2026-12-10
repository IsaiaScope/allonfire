# Next.js 16.5 upgrade

## Intent

Move AllOnFire from `next` 16.3.6 to 16.5.1, close the security advisories that
apply to it, and bring the agent skills in step with the installed version.

## Goals

- `next` and `@next/playwright` at one version in every package, and a test that fails when they drift.
- `sharp` in `packages/storage` at 0.35.6, so the API reads uploads with the patched libraries.
- An exposure verdict per advisory, with the code it rests on.
- Every change from 16.4.0 to 16.5.1 that touches this repo handled or ruled out.
- The `next-*` skills taken from the `v16.5.1` tag, plus `next-bundle-optimizer` and `next-performance`.
- All four Stages green and both Apps built as Docker images.

## Non-goals

- Adopting new features (`<Link prefetch="navigation">`, `ensureStatic`, `router.experimental_prepare`, `next analyze`).
- Raising the `next` peer ranges (`^16.0.0`): no test pins them.
- Updating the other pinned skills.

## Constraints

- Branch off `dev`; the owner reviews and commits.
- Upgrade reminders stay on (`experimental.agentUpgrade`, default `security`), and the managed blocks `next dev` writes in `apps/*/AGENTS.md` are committed, as the rules block already is.

## Approaches

| Approach | Trade-off |
|---|---|
| 16.5.1 (picked) | Every fix plus eight weeks of changes to check; 16.5 is the maintained line |
| 16.4.6 | Same security fixes, fewer changes; a second upgrade soon after |
| Stay on 16.3 (16.3.8) | Leaves the 16.4.1 and 16.4.5 advisories open |

## Exposure on 16.3.6

Seventeen advisories, from three security releases (16.3.8, 16.4.1, 16.4.5).
"Self-hosted" holds for every row: the Apps run `next`'s standalone server in
Docker.

| Advisory | Fixed in | Verdict | Why, and where |
|---|---|---|---|
| `GHSA-673q-mjm6-r5xr` critical, `use cache` typed arrays, remote code execution | 16.4.1 | **Exposed** | `imageFonts` returns two `ArrayBuffer`s under `"use cache"`: `apps/back-office/src/features/metadata/utils/image-fonts.ts:11`, `apps/laura/src/features/metadata/utils/image-fonts.ts:11`, from `packages/design/src/designs/{japan,ocean}/image-fonts.ts:9`. The mechanism is not published, so reachability is unknown |
| `GHSA-p3m5-59mp-jv5r` high, Server Actions denial of service | 16.4.1 | **Exposed** | Both Apps ship Server Actions (`"use server"` in `packages/auth/src/features/next/actions/`, `apps/*/src/features/*/actions/`) |
| `GHSA-2464-fhr4-w9xw` critical, image optimizer SVG, remote code execution | 16.4.1 | Not exploitable in Production | Documented for glibc; the image is `node:24-alpine`, musl (`docker/Dockerfile:6`). Next's `sharp` 0.35.4 is still below the fix |
| `GHSA-7qx7-33qx-rqx2` SVG rejection bypass | 16.4.5 | Exposed, low | `/_next/image` is on in both Apps; no source an attacker can write an SVG to was found (`packages/auth/src/features/next/utils/with-provider-pictures.ts:22`) |
| `GHSA-mcj8-r9mp-w47p` SSG cache poisoning with a root catch-all | 16.3.8 | Possibly exposed | `apps/*/src/app/[locale]/[...rest]/page.tsx` beside prerendered metadata routes |
| `GHSA-39w2-rjm5-chcv` low, dev MCP endpoint | 16.3.8 | Exposed in Local only | `next dev`, also reachable over the tailnet |
| `GHSA-mfr8-8qww-v76h` `use cache` through `unstable_cache` | 16.4.5 | Not exposed | No `unstable_cache` anywhere |
| `GHSA-vc7v-qv4w-wrv8` nested `use cache`, root params | 16.4.5 | Not exposed | The only server `"use cache"` functions are `imageFonts`: they call no cached function and read no root param |
| `GHSA-h694-7cp9-m8p3` nested `use cache`, root params | 16.3.8 | Not exposed | Same reason |
| `GHSA-vvgp-ww4w-46vf` fallback shell poisoning | 16.4.5 | Not exposed | Affects 16.4.0 and later only, and `partialPrefetching: true` (`packages/core/src/features/next/config/utils/aof-create-next-config.ts:108`) |
| `GHSA-rhh4-g77r-r9qj` binary arguments to `use cache` | 16.4.5 | Not exposed | Cached functions take objects, ids and options, never bytes |
| `GHSA-pc58-hwjq-p385` forwarded fetched responses | 16.4.5 | Not exposed | The route handlers (`app/logo`, `app/launch`, `app/manifest-icon`) generate files; none returns a fetched response |
| `GHSA-f3mh-rxg3-f5g2` HttpOnly cookie on Edge routes | 16.4.5 | Not exposed | No `runtime = "edge"`; cookies are set in `proxy.ts` on Node (`packages/auth/src/features/next/utils/with-session-refresh.ts:19`) |
| `GHSA-cjq9-62q9-8jv4` image optimizer request forgery | 16.3.8 | Not exposed in practice | One remote host, Google's (`packages/auth/src/shared/constants/auth.ts:204`); Laura has none |
| `GHSA-3w37-wq28-93x7` Draft Mode leak | 16.3.8 | Not exposed | No `draftMode` |
| `GHSA-f87g-xv8r-7p7x` metadata image routes | 16.3.8 | Not exposed | Webpack builds only; the Apps build with Turbopack |
| `GHSA-4jqv-mc3x-m676` Pages Router cache poisoning | 16.3.8 | Not exposed | No Pages Router |

`sharp` 0.34.5 in `packages/storage` has its own advisories (`GHSA-wq5f`,
`GHSA-rgj7`, `GHSA-f88m`). The API reads a file's header before refusing its
format (`packages/storage/src/features/image/prepare/prepare-image.ts:92`), so
an SVG upload reaches the SVG library. Uploads need a Session and Production is
musl: low risk, fixed here.

## Left to the builder

- The order of the tasks, and where the drift test sits.
- Whatever a gate turns up on 16.5.1: fix it in this branch and record it in the plan.
