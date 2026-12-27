# Relapse

A local Tauri 2 workspace for Lua and Luau, built with Rust, React, TypeScript and Monaco. The Windows, macOS and Linux builds use the platform webview. Fonts, icons and the Monaco worker ship with the app.

## Start

Install Node 22.18 or later with npm, stable Rust with rustfmt and Clippy, and the [Tauri desktop prerequisites](https://v2.tauri.app/start/prerequisites/) for your system. Linux builds require GTK 3 and WebKitGTK 4.1 development packages, a C/C++ toolchain and pkg-config. Windows builds require MSVC and WebView2. macOS builds require the Xcode command line tools.

From the directory containing package.json run

```sh
npm ci
npm run tauri -- dev
```

For a production bundle run `npm run tauri -- build`. The default bundle location is `src-tauri/target/release/bundle`. To build just the executable use `npm run tauri -- build --no-bundle`. Add `--debug` for a development binary with embedded assets. Build on each target OS.

The accompanying Linux x86-64 executable is an unsigned release build. It needs GTK 3 and WebKitGTK 4.1 and runs without a Vite server. Run `install.sh` beside it to add Relapse, with its icon, to the app menu. The app identifier is still `dev.strata.workspace`, the project's first name, so settings and folder access carry over.

For browser UI development use `npm run dev` and open the local address shown by Vite. This mode uses the Starter library and browser storage. Native file dialogs, filesystem, Rust diagnostics, desktop launch and custom window controls require Tauri.

## Appearance and console

Press Ctrl+comma to open Settings. Search across categories, theme names and keyboard shortcuts. Escape clears a search, then returns to the editor.

- **Appearance** shows three theme previews. Choose **Browse all themes** for the full gallery, or use the palette in the title bar. Pick an accent, then adjust UI scale, layout and menus. **Custom themes** lets you create or import a palette.
- **Background** controls surface opacity, wallpaper and seasonal effects. Glass blur in Appearance affects menus and supported Wayland desktops; wallpaper blur is independent.
- **Editor** has a live typography preview, typing, code display, cursor and diagnostics settings. **Accessibility** includes motion and performance options.
- **Files & saving** controls the default folder, recent history and auto-save. Auto-save can run one second after the last edit in each existing file or when its editor loses focus. New drafts require a manual save.
- **General** holds startup, tabs, panels, settings backup and reset. Copy JSON to the clipboard, or paste a backup to replace the included preferences. Restoring defaults preserves installed custom themes.

The console shows the last 300 session messages. Use the magnifier to filter the current view and Escape to return. Select message text or use Copy to export visible messages, including timestamps when enabled. Scrolling up pauses automatic following. Use the down arrow to resume. Clear removes session messages and preserves active diagnostics. Select a problem to jump to its location. The narrowest layouts hide timestamps and follow controls to keep the panel compact.

## Side editor, tabs and Clients

Click the split icon in the tab strip to create a separate .lua tab on the right. Click inside a pane to direct typing, file actions and Problems to that script. Choose another tab or explorer entry to change the focused pane. Both panes can reopen saved scripts from the last session. Unsaved drafts exist only in memory.

Right-click a tab or its pane header and choose Rename. F2 renames the focused script. Leaving off the extension keeps the old one. Drafts get a new suggested file name. Renaming a saved file also renames it in the Starter library or on disk, keeping any unsaved edits in memory. The disk operation requires hard-link support in the same directory and refuses to replace an existing file. Use Save as on unsupported filesystems.

The Autoexecute section in Explorer stores a persistent list of saved .lua and .luau paths that execute automatically once per ready Relapse session, and can also save scripts directly into Relapse's `autoexec` directory (`~/.config/relapse/autoexec`).

### Relapse backend, Clients & Profiles

Relapse connects directly to local Relapse Unix domain sockets (`/tmp/relapse.sock` and `/tmp/relapse-<profile>.sock`) using the framed JSON protocol from `relapse-sdk` and `relapsegtk`.

- **Live client discovery & targeting**: Open Clients to view all active Relapse sockets, their profile name, account cache (`<dataDir>/account.json`), live status (`Ready` / `Waiting for game`), PID, live experience name, Place ID, Game (Universe) ID, and Job ID. Pin specific clients to target `Execute` (`Ctrl+Enter`), or leave unpinned to execute on all ready clients.
- **Console output redirection**: When enabled in Settings → Relapse, Relapse attaches `relapsegtk.session.v2` (`session.luau`) and `relapsegtk.console.v3` (`console.luau`) so `print`, `warn`, `info`, runtime errors, and `rconsole*` calls stream straight into the bottom Output console.
- **Profiles & launcher**: Create, rename, delete, and launch Relapse profiles via `~/.local/bin/relapse-launcher` (with optional Place ID / Job ID join targets), and open Relapse's `workspace` or `autoexec` folders directly in the Explorer. Global settings sync with `~/.config/relapse/config.json`.

## Online scripts

Online → Script Library lists scripts from ScriptBlox and Rscripts with their picture, game, views and labels. Requests go through the Rust backend (`src-tauri/src/scripts.rs`), which only contacts scriptblox.com and rscripts.net. Pictures load directly from those sites. ScriptBlox supports filters. Rscripts supports search and sorting only. ScriptBlox asks every integration to show "Powered by ScriptBlox.com", so keep that line.

Scripts are written by strangers and are not checked. Opening, inserting or copying one only handles its text. Relapse cannot run it. Browsing needs the desktop app.

## Working with scripts

- Start in the editable Starter library. It is stored in local webview storage. Use Save as to export examples. Open folder in the Explorer heading switches the default directory and keeps current tabs open.
- Select a folder row to target it for New file or New folder. Click the root name to target the top level again. Hover over the actions to check the target. Explorer search and the palette include loaded folders, favorites and recent scripts. Expand native directories to load their children. Refresh rescans the listing. It preserves open buffers.
- Supported disk files are UTF-8 .lua, .luau and .txt up to 16 MiB. The backend remembers paths selected through native dialogs in access.json in the app data directory. Remove this file with the app closed to revoke saved paths. Clear history only clears the recent list. Normal Save checks the previous contents before replacing a file via a temporary file. Use Save as if the disk copy changed. Settings, layout and saved tab paths persist. Unsaved edits stay in memory and prompt before closing. There is no crash recovery.
- Ctrl+K opens commands and files. Use arrows and Enter to choose. Esc dismisses the palette or returns from Settings. Ctrl+N/O/S create, open and save. Ctrl+Shift+S opens Save as. Ctrl+W closes a tab. Ctrl+B and Ctrl+J toggle panels. Ctrl+backslash opens an independent .lua draft beside the current script. Use the same shortcut to collapse the split and keep both tabs. Drag separators to resize or double-click to reset. Ctrl+comma opens Settings. Command works as Ctrl on macOS.
- Monaco provides Ctrl+F search, Ctrl+H replace, undo, redo, bracket matching, indentation folding, minimap and word suggestions. The Shortcuts page remaps workspace commands and checks duplicates and common reserved editor combinations. System shortcuts and Monaco bindings may take precedence.
- Launch Roblox launches the default Relapse profile via `~/.local/bin/relapse-launcher` on Linux (or `roblox:` on Windows/macOS). Choose Browser in General to open Roblox Discover.
- Execute (`Ctrl+Enter`) submits the active script to all ready Relapse clients (or the clients pinned in the Clients page), streaming output into the Console when output redirection is enabled.

## Language support

The Monaco Monarch tokenizer handles common Lua and Luau tokens. Completion combines document words, selected Roblox names and snippets such as GetService, WaitForChild, Connect and local control flow. These are static suggestions. There is no project symbol index, type checking, Roblox API validation or language server.

The desktop app uses full_moon with Luau enabled for both Lua and Luau, so it accepts Luau extensions in .lua files. The active script is checked after a 350 ms pause. Up to 100 parser diagnostics and 100 line-based warnings appear with clickable locations. Warnings suggest task replacements for simple wait, spawn and delay calls. They can miss nested calls or flag shadowed names and multiline strings. Locations may be approximate around Unicode or incomplete syntax. Plain text and buffers over 500,000 UTF-16 units skip live diagnostics. No scripts are run during analysis.

## Checks

```sh
npm run lint
npm run format
npm test
npm run build
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

The frontend tests cover paths, names, warning positions and shortcut normalization. Rust tests cover session changes, thumbnail validation, safe renaming, Luau parsing and error lines, extensions, saving and conflicting disk edits. For a manual check, create a new script, type an invalid declaration, inspect Problems, undo it, save, toggle split and reopen. Test a changed tab with Cancel before discarding it.

## Project layout

- src/main.tsx coordinates navigation, commands, tabs, panels and session restoration.
- src/Editor.tsx owns Monaco models, themes, markers and completion providers.
- src/Explorer.tsx, Settings.tsx, Console.tsx and Overlay.tsx implement the explorer, preferences, output panel and command palette. ThemePicker.tsx and themes.ts share colors with Monaco.
- src/state.ts defines settings, path utilities, warnings and starter scripts. src/documents.ts handles delayed saves, save-time text cleanup and restorable pane layouts. src/io.ts separates local storage and desktop requests.
- src/style.css contains design tokens, layout, motion and responsive rules.
- src-tauri/src/main.rs owns native dialogs, scoped file operations, the clipboard, launching and parser commands. Tauri capabilities live in src-tauri/capabilities.

- src-tauri/src/relapse/ implements the Relapse Unix socket transport, `@main` / `relapsegtk.session.v2` / `relapsegtk.console.v3` client bridges, profile & config store, autoexec sync, and launcher (matching `relapse-sdk` and `relapsegtk`).
- src-tauri/src/roblox.rs requests public Roblox metadata and avatars. src/Clients.tsx manages live clients, targeting, profiles, and launching.
