# Release validation record: 0.4.0

Validation date: 2026-12-03. Release: `0.4.0`. Branch: `main`, after pull requests #39, #40 and #41. Tag: `v0.4.0` at commit `9cd913b`. Toolchain: Node.js 24.22.3, npm 11.19.1, Vite 8.2.2, `@vitejs/devtools` 0.4.8, Chromium.

This record holds the evidence for the `0.4.0` release. The command that produced it is `bash scripts/publish.sh --dry-run`, the same gate that the publish script runs before it packs and publishes a package.

## Results

| Check | Command | Result |
|-------|---------|--------|
| Build | `npm run build` | All five workspaces build. The panel assets land in `packages/client/dist`. |
| Types | `npm run check` | 0 errors, 0 warnings. |
| Unit suite | `npx vitest run --maxWorkers=2` | 41 files, 542 tests pass. |
| Browser suite | `npm run test:e2e` | 14 Chromium tests pass in 55.2 seconds. |
| Time travel | `node scripts/verify-time-travel.mjs` | Record `2 / 2`; undo `1 / 2` at `0`; redo `2 / 2` at `1`. No phantom snapshot. |
| Editor | `node scripts/verify-editor.mjs` | The configured editor receives the source path, line, and column. A path outside the project root is rejected. |
| Pokédex | `node scripts/verify-pokedex.mjs` | 20 distinct `PokemonCard` instances, `card -> page -> layout` ancestry, element inspection, source navigation. |
| Large tree | `node scripts/verify-stress.mjs` | 1,000 instrumented instances; 1,000 mounted; mount, authorize, panel and sync in 3,497 ms; unmount and sync in 1,090 ms. |
| SSR and SQLite | `node scripts/verify-ssr-sql.mjs` | 9 checks: initial SSR HTML without JavaScript, hydration, redirect, error, upload, server-sent events, request isolation, SQL spans. |
| Production | `node scripts/verify-production.mjs` | The production previews hold no DevTools runtime, dock, globals, or routes. |
| Package gate | `npm run release:check` | All five packages pass the manifest scan and `npm pack --dry-run`. |
| Consumer | `node scripts/verify-package-consumer.mjs` | Plain Vite, SvelteKit, runtime and panel assets, types, SQLite export, MCP executable, and production builds pass in an isolated project. |

The gate prints `Release validation passed. No packages published.` and exits with status 0.

## Environment notes

The Todo SQLite fixture loads the native `better-sqlite3` driver. The driver is compiled for the Node.js version that installed it, so the checks that use the fixture need the same Node.js version as the install. A mismatch makes the fixture answer with HTTP 500, and the server log names the two `NODE_MODULE_VERSION` values. The rebuild is `npm rebuild better-sqlite3 --prefix tests/apps/todo-sqlite`. This run used Node.js 24, the version that the documentation and the continuous integration workflow use.

## State of the branches

Three branches carried commits that `main` did not have. All three are superseded, and none of them is merged.

The pull request history agrees with that decision. Pull requests #6 and #13 carried the first two branches, and `main` merged them at the time. Later work replaced both. Pull request #10 carried the third branch, and the maintainer closed it without a merge.

| Branch | Commits | Decision |
|--------|---------|----------|
| `fix/timeline-event-detail-column` | 9 | Not merged. The branch replaces the shared `SplitPane` with a bespoke mouse-only resize, renders every node instead of the virtualized window, removes the open-in-editor action, and breaks the browser selectors that look for the `State` tab and the `.state-row` markup. `docs/04_client.md` names the current behavior, so the branch contradicts the specification. The one idea that `main` does not have is a counter on the `Props` and `State` tabs. It needs a fresh implementation with an explicit `aria-label`, so that the browser selector that looks for the `State` tab still matches. |
| `origin/fix/state-across-routes` | 5 | Not merged. `main` already has the snapshot detail panel, the click-anywhere row action, the previous-snapshot diff, the restore with rebuild, and the recording default that the branch carries. Merging it would replace the resizable, accessible time-travel layout with a fixed 280-pixel column. |
| `chore/remove-ai-slop-1` | 3 | Not merged as a whole. The branch removes comments that carry the rationale for two capture-adjacent mechanisms, and it conflicts with `main` in seven files. The one live code change in it, an identical conditional in the component tree, is merged. |

The branches stay in the repository. The record is the reason they are not merged, and the counter idea is not lost with them.

## Notes on the release

- The registry latest is `0.3.2`. Versions `0.3.3`, `0.3.4` and `0.3.5` were prepared but never published. Version `0.4.0` is the first release after `0.3.2`.
- The publish command needs an npm login and a two-factor code. The release script skips a package that is already on the registry, so a publish that stops part way through can run again.
- The publish ran on 2026-12-03 and stopped on the first package with `E404`, because the npm token in the user configuration cannot publish. Nothing reached the registry, so the registry latest stays `0.3.2` until the publish runs with a token that has publish permission.
- The changes after the `v0.4.0` tag touch no file that ships inside a package. `git diff v0.4.0 origin/main -- packages/ package.json package-lock.json` is empty, so a publish from `main` carries the same artifacts as the tag.
