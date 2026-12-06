# Changelog

## 0.4.1 — 2026-12-06

### Fixed

- The publish script could not finish npm's two-factor challenge on an account that uses a passkey and has no one-time password. The script called `npm publish` directly, and npm opens the passkey page only when stdin and stdout are a terminal. `scripts/publish.sh` now calls `scripts/npm-publish-passkey.mjs`, which opens the npm auth URL in the browser, waits for the passkey, reads the one-time token, and retries the same tarball with `--otp`. A challenge that expires starts a new one instead of failing the release.
- The publish script published a version again while the registry was still processing it. The registry accepts a publish with HTTP `202` and updates the package metadata minutes later, so the metadata check alone missed the version. The script now also checks the version tarball, and it skips a package that is already there.
- `node scripts/bump-version.mjs` renamed the historical validation record `docs/validation/release-0.4.0-validation.md`. A validation record keeps the name of the release it validates, and the script now leaves that file name alone.

## 0.4.0 — 2026-12-03

### Added

- The browser suite now runs the Pokédex check. `node scripts/verify-pokedex.mjs` starts and stops its own Pokédex server on port `5176`, so the check no longer needs a server that a person started by hand. CI installs the Pokédex fixture and runs the check with the other browser checks.
- The browser suite now runs the time-travel check. `node scripts/verify-time-travel.mjs` starts and stops its own SvelteKit server on port `5174`, so the check no longer needs a tmux session that a person started by hand.
- The browser suite now runs the editor check. `node scripts/verify-editor.mjs` starts and stops its own plain Svelte server on port `5177` and confirms that the configured editor receives the source path, line, and column, and that a path outside the project root is rejected.
- The component detail panel shows a count badge on the `Props` and `State` tabs, so a developer sees how many props and how many tracked values a component holds without opening each tab. The badge is hidden when the count is zero. The tab buttons keep the accessible names `Props` and `State`, so the browser suite selectors still match.

### Fixed

- The Pokédex fixture started on port `5174`, the port that the SvelteKit fixture uses. The fixture now starts on port `5176`, the port that the documentation and the verification script name.
- The unit tests for the Vite plugin transform and the runtime state handler called copies of the production functions. The copies had drifted, so the tests passed while the production code behaved differently. The tests now call the production functions.
- The version check missed the agent skill that documents the runtime and panel APIs. `node scripts/bump-version.mjs --check` now scans `skills/debug-with-devtools.md` and reports a version reference in that file.
- The API reference counted three legacy routes outside `/api/`. The plugin mounts four.
- The component tree rendered a render duration through a conditional whose two branches returned the same text. The branches are gone.
- The release scripts read `npm pack --json` correctly under npm 12. npm 12 returns an object keyed by package name where npm 11 returned an array, so the package gate, the publish script, and the consumer check failed to read the tarball. The three now normalize the output and run under both versions.
- CI runs the release scripts under npm 12 as well, so a change to npm that breaks them is caught before a release.
- The runtime guide described a "Phase 1 — passive buffer" that the plugin did not implement. It now describes the real loading and queueing behavior.
- The `window.__SVELTE_DEVTOOLS_RUNTIME__` type described the placeholder runtime. It now describes the live runtime, so the type no longer lists members the runtime does not have.
- The agent guide described the dock authorization of an older Vite DevTools host, and the mandatory time-travel procedure used that flow. The guide now uses the six-digit `devframe auth code` of the supported `@vitejs/devtools` 0.4.8 host and points at `node scripts/verify-time-travel.mjs`, which runs the same assertions.
- The agent guide selected snapshots with selectors that the panel does not render, and it rebuilt the panel in a directory that made the next command start the panel package server instead of the fixture.
- The server guide described one response preview limit for every server span. The SvelteKit span and the fetch span use different limits, and the guide now states each one.
- The status endpoint did not advertise the command polling endpoints. `GET /__svelte-devtools/api/` now lists `/api/commands` and `/api/commands/result`.
- The contributor guide did not name the time-travel, editor, and Pokédex checks that the browser job runs, and the MCP quick reference did not name the `commands/result` endpoint.
- The SSR and SQLite check reported a bare `500` when the Todo SQLite fixture could not load the native `better-sqlite3` driver. The check now tests the driver first and names the rebuild command. The agent guide, the contributor guide and the fixture guide state that the driver is compiled for one Node.js version and must be rebuilt after a Node.js version change.

### Removed

- The passive runtime placeholder. `getInitScript()` and `createPassiveRuntime()` shipped in the runtime package, but the Vite plugin never injected them. The plugin loads the runtime module directly and buffers early calls in `window.__SVELTE_DEVTOOLS_QUEUE__`. The unused `getInitScript` export is gone.

### Changed

- CI now runs on Node.js 24. The build, type check, unit test, and package gate jobs run on Node.js 22 and Node.js 24, so a change cannot break the declared minimum. The browser suite runs on Node.js 24.
- The documented Node.js workflow is Node.js 24. The declared minimums are unchanged.
- The dependencies move to their latest releases. `@babel/parser` and `@babel/types` move to 8, `magic-string` to 1, `vis-network` to 10, and `happy-dom` to 21. The rest move to their latest patch or minor release.
- The lockfiles are generated with npm 12. npm 11 leaves out the optional wasm dependencies that the `@rolldown/binding-wasm32-wasi` entry needs, so a lockfile it writes fails `npm ci` on Linux. `CONTRIBUTING.md` records the regeneration steps.
- The Todo SQLite fixture approves the `better-sqlite3` install script. npm 12 does not run dependency install scripts unless they are approved, and the native driver would otherwise go unbuilt.
- The browser suite reads its ports from `SVELTE_E2E_PORT` and `SVELTE_E2E_KIT_PORT`. The defaults are unchanged.
- The publish script skips a package that is already on the registry at the release version. A publish that stops part way through can now be run again.
- The publish script takes `--skip-validation`, which skips the test, browser, stress, SSR, production, and consumer checks. It still builds the packages and runs the package gate. A failed publish now explains how to supply a two-factor code.
- `npm run bump-version <version>` moves every release reference in one step. It updates the manifests, the internal dependency ranges, the shared `DEVTOOLS_VERSION` constant, the lockfile, and the docs that name the release. `npm run bump-version -- --check` reports a reference that names another version, and CI runs it.
- The MCP package declares the same Node.js engine range as the Vite plugin: `^20.19.0 || >=22.12.0`.

### Security

- The `happy-dom` advisory for parsing untrusted HTML is resolved by the major update. Four low severity advisories remain in the SvelteKit 2 dependency chain (`cookie`, `deepmerge`, `@sveltejs/kit`, `@sveltejs/vite-plugin-svelte`). They live in SvelteKit itself, so they affect a consumer only while that consumer runs SvelteKit 2. The plugin declares `peerDependencies: "@sveltejs/kit": "^2.55.0"` and the fixtures test that line. SvelteKit 3 moved the `Handle` type to `@sveltejs/kit/hooks`, so supporting it changes the public type surface and the peer range. That belongs in its own change, not in a dependency refresh.

### Release notes

- Versions 0.3.3, 0.3.4 and 0.3.5 were prepared but never published to the registry. Version 0.4.0 is the first release after 0.3.2.

## 0.3.5 — 2026-11-15

### Fixed

- Searching the Components tab no longer takes down the panel. A query that matched no component threw `TypeError: Cannot convert object to primitive value` and left the panel blank. State values reach the panel through `toDisplayValue`, which returns objects with a null prototype, and the filter called `String()` on them.
- The component search filter and the tree filter now use one shared predicate. They had drifted apart, and only the tree filter matched state values.
- The JSON tree no longer calls `String()` on a symbol, which throws.

### Added

- A browser test for the component search. It covers a match on a state value, a query with no match, and clearing the query with Escape.
- A browser test for the component graph. It finds a node on the canvas and checks that a double-click opens the component in the tree.

## 0.3.4 — 2026-11-15

### Fixed

- The inline runtime init script and the TypeScript passive runtime now expose the same methods. The script was missing `unregisterComponent`, `startInspectBatch`, `endInspectBatch`, and `flushAllEffects`, and its drain loop had no `unregisterComponent` case. A call to one of those methods before activation was dropped instead of queued.

### Changed

- The init script binds a missing runtime method to a no-op instead of throwing during activation.

## 0.3.3 — 2026-11-15

### Added

- The changelog entries for releases 0.2.0, 0.2.1, and 0.2.2. The three releases shipped without a changelog entry.

### Fixed

- The API endpoint table in `AGENTS.md` listed four implemented endpoints as missing: `GET /api/status`, `DELETE /api/server-events`, `GET /api/commands`, and `POST /api/commands/result`.
- The release context in `docs/VITE.md` and `docs/inspiration.md` named an old release.

## 0.3.2 — 2026-11-15

### Added

- A Svelte error boundary around the panel views. When a view throws, the panel shows the error message and a retry button instead of going blank. The header and sidebar stay usable.
- The Components tab search matches state values, not only state keys. Press Escape to clear the query.

### Changed

- The search filter moved to `packages/client/src/lib/component-search.ts` with unit tests. State values are searched two levels deep, so a large nested object cannot stall the filter.

## 0.3.1 — 2026-11-15

### Removed

- Unused panel code. `packages/client/src/panel.ts` was a second, older panel bootstrap with no entry point. `ServerView.svelte` was superseded by the Network panel. `SearchBox.svelte` and `ErrorBoundary.svelte` were never imported.
- The unused `beaconUrl` helper in the client API module. The panel sends every request with `apiFetch`, which sets an `Authorization` header.
- `scripts/release.sh`, a wrapper that only ran `scripts/publish.sh`. The publish script remains the entry point.

### Changed

- The Settings scale list comes from the shared `UI_SCALES` value. The two lists can no longer drift apart.

## 0.3.0 — 2026-11-15

### Added

- Open a component instance from the graph. Double-clicking a node switches the panel to the Components tab and selects that instance. The graph header states the shortcut.
- A feature comparison document that maps panel behavior against React and Vite-like DevTools, with file-level evidence for every row.

### Fixed

- The graph double-click handler reads the node from the double-click event. A stale single-click selection can no longer open the wrong instance.

### Changed

- Release version references now come from the shared `DEVTOOLS_VERSION` constant in tests. A version bump no longer requires editing test expectations.

## 0.2.2 — 2026-09-05

### Added

- `npx svelte-devtools init` configures a standard Vite or SvelteKit app. The command adds the host and plugin calls and creates a development-only SvelteKit hook. It preserves generated options and does not evaluate application configuration. Use `--dry-run` to inspect the edits. Repeating the setup does not add duplicate imports.
- A fresh installation verification script checks a new project against the published packages.

## 0.2.1 — 2026-09-05

### Fixed

- The published packages ship the assets a consumer needs. A clean install no longer fails on a missing client build.
- Isolated consumer projects are verified against the packed tarballs.

### Changed

- Each package carries a `LICENSE` file and the publish metadata the npm registry needs.
- Release evidence and the accepted architecture decisions are preserved in `docs/`.

## 0.2.0 — 2026-09-05

### Added

- SQLite query tracing in the server adapter. The panel shows the statement, the database, the row count, and the execution time for each query.
- A correlated server and SQLite trace view. A server request shows its child SQL spans as a waterfall, with trace ID, span ID, and parent span ID.
- A Todo fixture app with SQLite, used to verify the tracing end to end.

### Fixed

- Server traces correlate to the request that produced them. Streaming responses return without waiting for the trace preview.
- Simultaneous trace parents sort before their children.
- SQL execution timings keep their precision.
- SQLite row counts are read without reading value getters.

### Changed

- Release validation covers real SSR and SQLite workflows, bounded mixed client and server history, and production preview isolation.

## 0.1.1 — 2026-09-05

- Bound Network panel history to 500 requests across client and server events. Prune clear-history markers so long sessions do not retain unbounded request data.
- Complete the official Svelte analyzer review locally and record contextual findings and their disposition.

## 0.1.0 — 2026-09-05

This is an early-development release for Svelte 5.20+ and Vite 8. APIs and behavior may change before 1.0.

### Added

- Distinct IDs for mounted component instances, with instance-targeted state editing and undo/redo history.
- Source navigation through the configured local editor, with project-root checks and visible launch errors.
- Nine MCP tools for agent inspection and acknowledged state edits. Runtime reads support explicit panel sessions, freshness checks, and server-side pagination.
- Metadata-only component discovery and bounded MCP HTTP responses and tool results.
- Resizable inspection panes, keyboard resizing, responsive layouts, and working display preferences.
- Request-to-mock configuration, plus regression coverage across plain Svelte and SvelteKit fixtures.

### Fixed

- Repeated components no longer collapse into a single registry entry.
- Streaming fetch and SSR responses return without waiting for trace previews. Preview reads are bounded.
- Production no-op tracing imports preserve global fetch.
- Component graphs preserve layout/page ancestry. Updated props and large panel syncs reach the HTTP cache.
- Non-JSON values display safely and remain read-only. Panel sessions stay isolated.
- Tree indexing removes repeated full-tree scans during large unmounts. Destroyed animation bookkeeping no longer blocks later recording.
- Release validation includes all five packages in dependency order and runs build, types, unit tests, browser tests, and package checks before publishing.

### Current boundaries

- The supported mocking workflow targets browser `fetch`. Browser mock rules do not intercept server-side fetches. Do not assume full XHR parity.
- Instrumentation covers component `.svelte` source. Standalone rune modules and precompiled libraries are outside the current coverage.
- Runtime inspection uses cached panel syncs. Keep an authorized Svelte panel open. Fresh timestamps do not prove the app is still connected.
- State edits require a live setter and JSON-compatible values. Derived values and non-JSON values remain read-only. Remote snapshot restore is not available through MCP.
- MCP limits each HTTP response to 4 MiB and each serialized tool result to 512 KiB. Oversized results return actionable errors.
- A live 1,000-component fixture verifies mount, update, keyboard selection, and unmount cleanup. Timings are local observations. They do not establish a general performance budget or full feature parity with Vue DevTools.
