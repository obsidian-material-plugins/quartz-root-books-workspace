# Integration test DOX

## Purpose

- Own isolated, real-Quartz verification for plugin installation, rendering, assets, routing, and documented watch behavior.

## Ownership

- Owns executable fixture runners under `test/integration/`.
- The parent plugin DOX owns package scripts and public verification documentation.

## Local Contracts

- Never modify the source parent checkout's content, configuration, lockfile, plugin cache, or public output.
- Create marked workspaces beneath the system temporary directory, validate every cleanup target, and remove workspaces by default.
- `RIP_KEEP_INTEGRATION=1` may preserve a workspace for explicit manual inspection; print every preserved path.
- Locate a real Quartz checkout from the containing tree or validated `RIP_QUARTZ_ROOT`; fail clearly when none exists.
- Accept a renamed host package when its Quartz bootstrap file and CLI bin mapping identify the checkout; template forks need not retain upstream's npm package name.
- Stage nearest host dependencies plus monorepo-hoisted packages into a fresh temporary dependency tree. Never add entries through a junction to the source host's node_modules.
- Use the host's installed `@quartz-community/*` packages in both full-build and
  watch fixtures; do not replace those npm sources with missing Git checkouts
  that trigger an implicit clone during configuration loading.
- `RIP_QUARTZ_STAGE_WRAPPER` may select an explicit host wrapper module for the neutral-record build case; keep normal tests independent of a particular consumer repository.

## Work Guidance

- Exercise the public CLI remove/add flow rather than constructing a successful plugin cache state by assertion alone.
- Use real Quartz builds for Page Type arbitration, plugin option surfaces, locale behavior, Preact identity, SPA/no-SPA assets, and base-path/subdirectory hosting.
- Verify the manifest-driven left sidebar layout, scoped Explorer replacement, authored root body, and right-side Graph together in the real host frame.
- Select repeated destinations through component-specific hooks; a book route may appear in the
  sidebar, latest preview, and complete library simultaneously.
- Keep the book selector directly visible in SSR and verify that the scoped Explorer—not an outer
  mobile shell—owns the independent native disclosure.
- Require the aggregate refresh emitter to keep incremental output consistent with the clean-build baseline.

Optional `RIP_SORTING_PLUGIN_ROOT` and `RIP_EXERCISER_PLUGIN_ROOT` point to separately
built local implementations for the neutral-name staging case. Validate package
identities and install through the public CLI; do not require sibling checkouts
for the normal integration gate. `RIP_QUARTZ_STAGE_WRAPPER` selects a real host's
staging module. The combined fixture uses a custom configuration directory and
authored Article Navigator keys without exposing either configuration tree.

## Verification

- Run `node test/integration/parent-build.mjs` after changing its fixtures or assertions.
- Run `node test/integration/watch-build.mjs` when changing watch fixtures or the documented aggregate-invalidation boundary; root aggregates and renamed navigation must be fresh; a clean full-build comparison is required.
- Run Prettier, ESLint, syntax checking, and `git diff --check` for integration runner edits.

## Child DOX Index

- No child AGENTS.md files.
