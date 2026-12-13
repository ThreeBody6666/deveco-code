# DevEco Code desktop UI refinement

Date: 2026-12-13

## Outcome

This iteration rebuilt the Windows desktop experience around a vertical workspace
navigation model. The home page and session page now share the same visual
language, resizable sidebar, project and session search, keyboard navigation,
and bottom status controls. The result was typechecked, covered by unit,
regression, and visual tests, benchmarked against a production build, packaged,
and installed over the existing desktop application with a verified rollback
backup.

The mobile layout was intentionally left out of this iteration.

## Scope and constraints

- Target: the Windows desktop app in `packages/desktop` and the shared web UI in
  `packages/app`.
- Preserve the existing session and timeline architecture.
- Keep the application stable and performant while replacing the desktop shell.
- Keep all local installation changes reversible.
- Do not restart the existing backend on port `4096` or the existing app server
  on port `4444`.
- Exclude mobile-specific behavior from this iteration.

## Work completed

### 1. Desktop shell and visual language

- Reworked the titlebar and workspace chrome for a calmer Editor-style desktop
  layout.
- Unified home, session, settings, and empty states around shared surface,
  border, type, spacing, and focus tokens.
- Updated both light and dark themes and retained readable contrast in narrow
  and wide windows.
- Kept the desktop titlebar height consistent with the renderer chrome.

### 2. Vertical session navigation

- Replaced the horizontal browser-like session treatment with a vertical
  navigation column.
- Added session and project filtering from `Ctrl+F`.
- Added arrow-key navigation and `Enter` to open the selected result.
- Prevented search shortcuts from firing while an IME composition is active.
- Limited long session titles to two lines.
- Displayed project names when sessions span multiple projects.
- Preserved the active session and composer draft when a background session is
  closed.
- Kept normal session switching behavior when the active session is closed.

### 3. Resizable, persistent sidebar

- Shared one resizable sidebar between the home and session pages.
- Added pointer dragging, keyboard adjustment, and a persisted width preference.
- Added double-click and `Enter` to restore the default width.
- Added explicit resize affordances and accessible labels.
- Kept the page content stable while the sidebar is resized.

### 4. Settings and composer polish

- Reworked the settings navigation, spacing, cards, controls, and responsive
  layout.
- Consolidated the connection state and settings entry at the bottom of the
  sidebar.
- Improved composer toolbar spacing, grouping, and contrast on desktop.
- Applied the same layout and interaction rules to empty and new-session states.

### 5. Verification and delivery

- Captured a production performance baseline before the final sidebar
  refinements.
- Ran the app and desktop TypeScript builds.
- Ran the existing unit suite and the desktop regression suite.
- Rendered light/dark, narrow/wide, home/session/search/settings visual scenes.
- Rebuilt the Electron desktop output from the verified sources and synchronized
  the application version to `1.17.32`.
- Ran a read-only installation preflight with process, path, hash, and service
  checks.
- Installed the new output into `E:\finish\DevEco Code`, retained the complete
  previous output tree as a rollback backup, and verified the installed tree
  byte-for-byte against the build.

## Verification results

| Check | Result |
| --- | --- |
| `packages/app` typecheck | Passed |
| `packages/desktop` typecheck | Passed |
| Existing unit tests | 40 passed |
| Desktop browser regression | 26/26 passed |
| Desktop visual scenarios | 13/13 passed |
| Production browser build | Passed |
| Electron desktop build | Passed |
| Installed output tree identity | Exact match |
| Installation services / native binaries | Unchanged |

The regression suite covers vertical session navigation, session search and
scrolling, sidebar resize behavior, workspace settings navigation, composer
behavior, question dock behavior, and edge cases around an unopened project.

## Performance

The production browser benchmark results for the final build were:

| Measurement | Previous baseline | Final build | Change |
| --- | ---: | ---: | ---: |
| Cached repaint, first correct sample | 17.7 ms | 18.5 ms | +0.8 ms |
| Cold session switch, median | 43.9 ms | 41.3 ms | -2.6 ms |
| Hot session switch, median | 19.8 ms | 16.1 ms | -3.7 ms |

The streaming regression ran under a 30x CPU slowdown with 320 history turns.
It delivered all 160 deltas and reported:

- 0 blank samples.
- 0 bottom-drift transitions.
- 0 replaced assistant rows.
- 0 replaced Markdown regions.
- 0 pending deltas at completion.

The streaming run took about 192.8 seconds versus 184.7 seconds in the previous
baseline. The timeline logic was not changed in this iteration; the geometry and
stability assertions passed.

Machine-readable results are recorded in
[`evidence/2026-12-13-desktop-refine.json`](evidence/2026-12-13-desktop-refine.json).

## Build and installation identity

- Renderer entry: `renderer/assets/main-DK3apIQx.js`
- Source output files: 1,607
- Source output tree SHA-256:
  `E55D76FA722CF1A39244AF18217BD34B9DFAC2812EED25CA375634C2993F4FCF`
- Installed output tree SHA-256: the same value
- Installed package version: `1.17.32`
- Installed application: `E:\finish\DevEco Code`
- Rollback backup:
  `E:\finish\.deveco-backups\out-backup-2026-12-13T06-19-41-039Z`
- Initial verified-install manifest, before the post-commit version sync:
  `E:\deveco-code-verification\20261213\ui-rewrite\installation\runs\ui-verified-20261213T060015965Z-97ecd765b04a4cb89a864ba811071e90\install-manifest.json`

The native executable was preserved byte-for-byte. Its file metadata still
reports `1.17.25`, while the application runtime package now reports `1.17.32`.
The two local development services retained their process identity throughout
installation. The packaged Electron window was not kept open after installation,
so a native-window visual smoke test remains the only manual follow-up.

## Reproduction

From the repository root:

```powershell
cd packages/app
bun run typecheck
bun run test:unit
bun run build
```

```powershell
cd packages/desktop
bun run typecheck
bun run build
```

The desktop regression scenarios use the reviewed local servers and are
available under `packages/app/e2e/regression`.

## Screenshots

### Vertical session navigation

![Vertical session navigation, light theme](assets/desktop-refine-2026-12-13/vertical-zh-light.png)

![Vertical session navigation, dark theme](assets/desktop-refine-2026-12-13/vertical-zh-dark.png)

### Session and project filter

![Session filter, light theme](assets/desktop-refine-2026-12-13/desktop-sidebar-filter-light.png)

![Session filter, dark theme](assets/desktop-refine-2026-12-13/desktop-sidebar-filter-dark.png)

### Wide-sidebar resize state

![Wide sidebar, light theme](assets/desktop-refine-2026-12-13/desktop-sidebar-wide-light.png)

![Wide sidebar, dark theme](assets/desktop-refine-2026-12-13/desktop-sidebar-wide-dark.png)

### Home

![Home, light theme](assets/desktop-refine-2026-12-13/home-light-1440.png)

![Home, dark theme](assets/desktop-refine-2026-12-13/home-dark-1440.png)

### Sessions and settings

![Session, light theme](assets/desktop-refine-2026-12-13/session-light.png)

![Session, dark theme](assets/desktop-refine-2026-12-13/session-dark.png)

![Settings, light theme](assets/desktop-refine-2026-12-13/settings-light.png)

![Settings, dark theme](assets/desktop-refine-2026-12-13/settings-dark.png)

The complete 28-image visual set is in
[`assets/desktop-refine-2026-12-13`](assets/desktop-refine-2026-12-13).
