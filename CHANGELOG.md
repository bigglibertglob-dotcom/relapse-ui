# Relapse BETA UI

## 2026-12-28 · Workspace and appearance update

### New and improved

- **Workspace:** Home and Editor now share the tab strip, Explorer and docked console. Home puts recent scripts and common actions side by side. Choose the startup view, move Explorer to either side and adjust tab width, close buttons, menus, status bars and shortcut hints.
- **Themes:** Browse 49 built-in themes: 26 Dark, 4 Light, 6 Holidays and 13 Live. Settings and Quick Appearance open the active category. Customize syntax and selection colors, film grain and scene intensity.
- **Glass:** Open **Settings → Themes → Glass & transparency** or the title-bar palette. Choose Solid, Transparent or Frosted. Window opacity is independent of menu opacity and menu blur. Frosted uses the system blur on supported Wayland desktops or the wallpaper blur slider with an in-app background.
- **Editor:** Find declarations with `Ctrl+Alt+O`, jump to a line with `Ctrl+G`, and copy a file location from Edit. Luau completions now respond to the receiver. New line commands cover commenting, duplication, moving, sorting and trimming.
- **Console:** Filter by severity, source and text. Pause the visible list while messages arrive, export visible entries to a text file and follow file locations to open scripts.
- **Accounts:** Select local profiles from Home or the editor. Launch individual or multiple profiles with a place ID or game link. Stop controls ask for confirmation and apply only to launchers started by this beta.

### Fixed

- Selecting Transparent or Frosted from Solid now lowers window opacity automatically. A live theme no longer changes how much of the desktop shows through. Returning to 100% opacity hides the desktop again.
- Removed the colored outline around the entire editor while preserving keyboard focus indicators inside editor tools.
- Fixed editor focus after leaving Home and prevented Enter in the theme picker from inserting text into a script.
- Corrected right-side Explorer resizing and account picker buttons overlapping profile names.
- Selecting offline profiles no longer falls back to every connected account. Clearing filtered logs preserves other entries and diagnostics.

### Settings and previews

The beta stores its own UI settings, tabs, recovery copies and file permissions. To bring over preferences, use **Settings → General → Copy JSON** in the original app, then **Import JSON** in the beta.

Side-by-side desktop screenshots: [Home](docs/previews/home.png) · [Editor and console](docs/previews/editor.png) · [Themes and glass](docs/previews/themes.png).
