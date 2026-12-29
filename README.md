# Relapse BETA UI

A local Tauri 2 workspace for Lua and Luau, built with Rust, React, TypeScript and Monaco. The Windows, macOS and Linux builds use the platform webview. Fonts, icons and the Monaco worker ship with the app.

[Changelog and fixes](CHANGELOG.md) · [Home comparison](docs/previews/home.png) · [Editor and console](docs/previews/editor.png) · [Themes and glass](docs/previews/themes.png)

![Original Relapse on the left and Relapse BETA UI on the right, showing the same Starter script](docs/previews/editor.png)

## Start

Install Node 22.18 or later with npm, stable Rust with rustfmt and Clippy, and the [Tauri desktop prerequisites](https://v2.tauri.app/start/prerequisites/) for your system. Linux builds require GTK 3 and WebKitGTK 4.1 development packages, a C/C++ toolchain and pkg-config. Windows builds require MSVC and WebView2. macOS builds require the Xcode command line tools.

From the directory containing package.json run

```sh
npm ci
npm run tauri -- dev
```

For a production bundle run `npm run tauri -- build`. The default bundle location is `src-tauri/target/release/bundle`. To build just the executable use `npm run tauri -- build --no-bundle`. Add `--debug` for a development binary with embedded assets. Build on each target OS.

On Linux x86-64, `npm run tauri -- build --no-bundle` produces `src-tauri/target/release/relapse`. It requires GTK 3 and WebKitGTK 4.1 and runs without a Vite server. The beta uses `dev.strata.workspace.beta` for its desktop UI preferences, tabs, recovery data and file grants. It still connects to the same local Relapse services, profiles and script folders. To transfer preferences, copy a settings backup from the original app and import it under General in the beta.

For browser UI development use `npm run dev` and open the local address shown by Vite. This mode uses the Starter library and browser storage. Native file dialogs, filesystem, Rust diagnostics, desktop launch and custom window controls require Tauri.

## Appearance and console

Home and Editor share the script tabs, Explorer and output panel. Select a tab to return to the editor. Use **Show Home at start** to choose the startup page independently of restoring your workspace. The default Relapse palette uses charcoal surfaces and rose accents. Existing beta preferences are preserved.

Press Ctrl+comma to open Settings. Search across categories, theme names and keyboard shortcuts. Escape clears a search, then returns to the editor.

- **Themes → Glass & transparency** has three window styles: Solid, Transparent and Frosted. The title bar palette has the same switch. Window opacity affects the workspace across all themes; menu opacity and menu blur are independent. On supported Wayland desktops, the system sets the strength of desktop blur. Performance mode pauses blur.
- **Appearance** includes animation style, film grain and scene intensity. Under Layout, adjust zoom, tab width, close buttons, Explorer side, menu bar, status bar and empty-editor shortcuts. The Explorer can be resized on either side with the mouse or arrow keys.
- The gallery and title bar palette group themes into **Dark**, **Light**, **Holidays** and **Live themes**. Both open to the category of your active theme. Imported and custom themes appear alongside matching built-ins. Press Ctrl+K and type a theme name to switch directly from the editor. For example, try Aurora, Mainframe, Synthwave or Still Water. The scene moves behind the workspace independently of the wallpaper. Disable Live backgrounds, turn off animations, enable Reduced motion or select Performance mode to keep only the palette.
- **Custom themes** starts with the active palette and lets you adjust window, selection and Luau syntax colors or attach a scene. Use the Relapse syntax mode for custom token colors. Save and apply the result, or copy and import theme JSON.
- **Background** selects what appears behind the workspace. With a preset, image, GIF or holiday wallpaper, Frosted softens the wallpaper using the Wallpaper blur slider. Choose Desktop to see other windows instead.
- **Editor** has a live typography preview, typing, code display, cursor and diagnostics settings. **Accessibility** includes motion and performance options.
- **Files & saving** controls the default folder, recent history and auto-save. Auto-save can run one second after the last edit in each existing file or when its editor loses focus. New drafts require a manual save.
- **General** holds startup, tabs, panels, settings backup and reset. Copy JSON to the clipboard, or paste a backup to replace the included preferences. Restoring defaults preserves installed custom themes.

The console retains the last 300 session messages. Output opens with All selected. Select Warnings or Errors to narrow it. Type in Filter to search and use the filter icon or a row’s source to narrow by source. Escape clears the filter. Copy and Save export the visible results with timestamps when enabled. Clear removes only visible session messages and preserves diagnostics.

Pause freezes the message list and counts incoming messages. Resume returns to the latest 300 messages. Diagnostics stay live while paused. Scrolling up stops automatic following without freezing messages. Use the down arrow to follow again. Compact layouts hide some controls.

Select a problem to jump to its location. When a log contains a location such as `Game.luau:12:4` or `Game.luau (12,4)`, the console links the first matching open tab. Use a full path when several tabs share a filename. Links never load unopened files.

## Accounts

Open **Launch an account** on Home or the account button beside Execute. The selector reads existing local profiles. Use + to create one or the people icon to open the full Clients page. Select multiple profiles by name. With none selected the existing default is all ready clients. If you select profiles and none are ready, the editor reports that instead of switching to other accounts.

Use a positive place ID or a public Roblox game URL in Join. Only the place ID is passed to the launcher. Launch all starts idle profiles. Stop and Stop all ask for confirmation and can only signal launcher processes this beta still owns. A game that detaches from its launcher, or was started elsewhere, must be closed separately.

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

- Start in the editable Starter library. It is stored in local webview storage. Use Save as to export examples. Open folder beside the workspace name switches the default directory and keeps current tabs open.
- Select a folder row to target it for New file or New folder. Click the root name to target the top level again. Hover over the actions to check the target. Explorer search and the palette include loaded folders, favorites and recent scripts. Expand native directories to load their children. Refresh rescans the listing. It preserves open buffers.
- Supported disk files are UTF-8 .lua, .luau and .txt up to 16 MiB. The backend remembers paths selected through native dialogs in access.json in the app data directory. Remove this file with the app closed to revoke saved paths. Clear history only clears the recent list. Normal Save checks the previous contents before replacing a file via a temporary file. Use Save as if the disk copy changed. Settings, layout and saved tab paths persist. Unsaved edits stay in memory and prompt before closing. Recovery copies, when available, appear on Home.
- Ctrl+K opens commands and files. Use arrows and Enter to choose. Esc dismisses the palette or returns from Settings. Ctrl+N/O/S create, open and save. Ctrl+Shift+S opens Save as. Ctrl+W closes a tab. Ctrl+B and Ctrl+J toggle panels. Ctrl+backslash opens an independent .lua draft beside the current script. Use the same shortcut to collapse the split and keep both tabs. Drag separators to resize or double-click to reset. Ctrl+comma opens Settings. Command works as Ctrl on macOS.
- Monaco provides Ctrl+F search, Ctrl+H replace, undo, redo, bracket matching, indentation folding, minimap and word suggestions. The Shortcuts page remaps workspace commands and checks duplicates and common reserved editor combinations. System shortcuts and Monaco bindings may take precedence.
- Launch Roblox launches the default Relapse profile via `~/.local/bin/relapse-launcher` on Linux (or `roblox:` on Windows/macOS). Choose Browser in General to open Roblox Discover.
- Execute (`Ctrl+Enter`) submits the active script to all ready Relapse clients (or the clients pinned in the Clients page), streaming output into the Console when output redirection is enabled.

## Language support

Use Ctrl+Alt+O or the outline icon in the active pane to find functions, methods, locals and types in the current script, including unsaved edits. The outline scans line-based declarations in buffers up to 500,000 characters. Ctrl+G goes to a line or line and column. Edit → Copy file location copies the path and cursor position and adds a return link in Output. The Edit menu and command palette also offer line comments, duplication, moving lines, sorting selected lines and trimming trailing whitespace.

The Monaco Monarch tokenizer handles common Lua and Luau tokens. Completion combines document words, snippets and static suggestions for receivers such as `task.`, `table.`, `game:` and `Players.PlayerAdded:`. These suggestions do not perform type checking or infer project-wide symbols.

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
- src/Editor.tsx owns Monaco models, themes, markers and completion providers. src/luauTools.ts indexes symbols and supplies member suggestions. src/consoleTools.ts handles filtering, export formatting and file locations.
- src/Explorer.tsx, Settings.tsx, Console.tsx and Overlay.tsx implement the explorer, preferences, output panel and command palette. ThemePicker.tsx and themes.ts share colors with Monaco. LiveScene.tsx renders the scenes and grain. beta.css adds appearance controls and workspace styles.
- src/state.ts defines settings, path utilities, warnings and starter scripts. src/documents.ts handles delayed saves, save-time text cleanup and restorable pane layouts. src/io.ts separates local storage and desktop requests.
- src/style.css contains design tokens, layout, motion and responsive rules.
- src-tauri/src/main.rs owns native dialogs, scoped file operations, the clipboard, launching and parser commands. Tauri capabilities live in src-tauri/capabilities.

- src-tauri/src/relapse/ implements the Relapse Unix socket transport, `@main` / `relapsegtk.session.v2` / `relapsegtk.console.v3` client bridges, profile & config store, autoexec sync, and launcher (matching `relapse-sdk` and `relapsegtk`).
- src-tauri/src/roblox.rs requests public Roblox metadata and avatars. src/Clients.tsx manages live clients, targeting, profiles, and launching.
