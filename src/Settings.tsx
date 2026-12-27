import {
	Accessibility,
	ArrowLeft,
	CodeXml,
	Download,
	Folder,
	Gauge,
	Image,
	Keyboard,
	Palette,
	Puzzle,
	RotateCcw,
	Search,
	SlidersHorizontal,
	Sparkles,
	Terminal,
	Upload,
} from "lucide-react";
import { memo, type PointerEvent, useEffect, useRef, useState } from "react";
import * as io from "./io";
import {
	combo,
	defaults,
	migratePrefs,
	type PluginMap,
	type Prefs,
	transparency,
} from "./state";
import { seasonalThemeId } from "./themes";
import {
	AccentPicker,
	ThemeExtensionsPanel,
	ThemePicker,
	WallpaperPicker,
} from "./ThemePicker";

type Field = [
	keyof Prefs,
	string,
	string,
	(string[] | [number, number, number])?,
];

const sections: Record<string, Field[]> = {
	Appearance: [
		["theme", "Theme", "Choose from Light, Dark, Holiday, or Custom themes"],
		["accent", "Accent color", "Highlights, cursor, selection, and controls"],
		[
			"surfaceOpacity",
			"Surface transparency",
			"See your desktop, or the background you picked, through the whole window",
			[15, 100, 1],
		],
		[
			"blur",
			"Glass & background blur",
			"Frosts what shows through. For other windows this is on or off; your desktop settings set how strong",
			[0, 36, 1],
		],
		[
			"opacity",
			"Overlay opacity",
			"Command palette, popovers, context menus, and notifications",
			[55, 100, 1],
		],
		[
			"radius",
			"Corner roundness",
			"Adjust rounded edges across buttons, tabs, inputs, and panels",
			[0, 18, 1],
		],
		[
			"floatingLayout",
			"Rounded inset panels",
			"Frame sidebar, editor, and console as soft rounded cards",
		],
		[
			"compactChrome",
			"Balanced compact layout",
			"Keep toolbars sleek so code and panels feel spacious yet tidy",
		],
		["scale", "UI scale", "Apply the new scale on release", [85, 115, 5]],
	],
	Background: [
		[
			"bgFit",
			"Image / GIF fit",
			"How uploaded images and animated GIFs fill the window",
			["cover", "contain", "repeat", "center"],
		],
		[
			"bgOpacity",
			"Background visibility",
			"Opacity of the wallpaper or animated GIF layer",
			[5, 100, 1],
		],
		[
			"bgBlur",
			"Wallpaper blur",
			"Soften the background image or GIF itself",
			[0, 30, 1],
		],
		[
			"bgDim",
			"Background scrim",
			"Subtle tint over busy wallpapers to keep text legible",
			[0, 85, 1],
		],
		[
			"holidayFx",
			"Holiday ambient effects",
			"Gentle snowfall, sakura petals, autumn leaves, or starlight on holiday themes",
		],
		[
			"holidayIntensity",
			"Holiday effect density",
			"Amount of ambient holiday particles",
			["subtle", "normal", "festive"],
		],
		[
			"autoHoliday",
			"Auto-detect seasonal holiday",
			"Apply the matching holiday theme automatically on launch",
		],
	],
	Extensions: [],
	Editor: [
		[
			"font",
			"Font family",
			"Bundled Liberation Mono (with true italic comments) or system monospace",
			[
				"Liberation Mono",
				"JetBrains Mono",
				"Fira Code",
				"Cascadia Code",
				"Consolas",
				"Menlo",
				"monospace",
			],
		],
		[
			"size",
			"Font size",
			"Supports exact decimal sizes (default 11.92 px)",
			[9, 24, 0.01],
		],
		[
			"lineHeight",
			"Line height",
			"Exact line height in pixels (default 18 px)",
			[12, 36, 1],
		],
		[
			"italicComments",
			"Italic comments",
			"Render -- comments using the italic font face",
		],
		[
			"ligatures",
			"Font ligatures",
			"Enable programming ligatures when supported by the typeface",
		],
		["indent", "Indentation", "Spaces per tab", [1, 8, 1]],
		["wrap", "Word wrap", "Fit long lines to the editor viewport"],
		["map", "Minimap", "Show a scrollable code overview on the right"],
		[
			"lineNumberMode",
			"Line numbers",
			"Standard, relative, or hidden gutter numbers",
			["on", "relative", "off"],
		],
		["lint", "Linting", "Check Luau syntax and legacy scheduler calls"],
		[
			"syntax",
			"Editor colors",
			"Syntax highlighting palette",
			["Relapse", "Monaco"],
		],
		[
			"cursorStyle",
			"Cursor style",
			"Shape of the editor text caret",
			["line", "block", "underline", "line-thin"],
		],
		[
			"cursorBlink",
			"Cursor animation",
			"Caret blink transition style",
			["smooth", "blink", "phase", "expand", "solid"],
		],
		[
			"smoothCaret",
			"Smooth caret glide",
			"Animate cursor movement smoothly between columns and lines",
		],
		[
			"bracketColors",
			"Bracket pair colors",
			"Colorize matching parentheses, braces, and brackets",
		],
		[
			"whitespace",
			"Render whitespace",
			"Display spaces and tabs in the editor",
			["none", "selection", "boundary", "all"],
		],
		[
			"indentGuides",
			"Indent guides",
			"Show subtle vertical block indentation guides",
		],
		[
			"stickyScroll",
			"Sticky scroll",
			"Pin enclosing function and block headers at the top",
		],
		[
			"autoClose",
			"Auto-close brackets & quotes",
			"Automatically pair (), [], {}, and quotes while typing",
		],
	],
	Performance: [
		[
			"motion",
			"UI animations",
			"Page switches, sliding tab markers, and menu transitions",
		],
		[
			"animPreset",
			"Animation feel",
			"Timing curve and speed for UI transitions",
			["smooth", "snappy", "bouncy", "minimal", "off"],
		],
		[
			"perfMode",
			"Performance mode",
			"Disables backdrop blur, holiday particles, minimap, and heavy effects for maximum responsiveness on huge scripts",
		],
		[
			"lintDelay",
			"Lint debounce delay",
			"Wait time after typing before parsing Luau syntax (ms)",
			[150, 1500, 50],
		],
	],
	Plugins: [],
	Workspace: [
		["limit", "Recent files", "Maximum number of recent entries", [1, 25, 1]],
		[
			"autoSave",
			"Auto-save saved scripts",
			"Automatically persist edited disk/Starter scripts",
			["off", "delay", "blur"],
		],
		[
			"trimWhitespace",
			"Trim trailing whitespace on save",
			"Strip trailing spaces from lines when saving",
		],
		[
			"finalNewline",
			"Ensure final newline on save",
			"Append a trailing newline at end of file if missing",
		],
		[
			"middleClickClose",
			"Middle-click closes tabs",
			"Click any tab with the middle mouse button to close it",
		],
		[
			"doubleClickNewTab",
			"Double-click tab bar for new script",
			"Double-click empty tab strip space to open a blank draft",
		],
		["restore", "Restore workspace layout", "Remember open files and panels"],
		["sidebar", "Explorer", "Show the left script & plugins sidebar"],
		["output", "Output panel", "Show the bottom console & problems panel"],
		["split", "Split editor", "Edit two independent scripts side by side"],
	],
	Hotkeys: [],
	Behavior: [
		[
			"start",
			"Startup page",
			"First screen shown on launch",
			["Editor", "Home", "Online"],
		],
		["splash", "Startup screen", "Show brief loading progress on launch"],
		[
			"confirm",
			"Confirm clear",
			"Ask before clearing an editor buffer",
		],
		[
			"confirmClose",
			"Confirm closing unsaved tabs",
			"Prompt before discarding modified scripts",
		],
		[
			"notify",
			"Notifications",
			"Show brief toast feedback (errors always appear)",
		],
		[
			"launch",
			"Launch Roblox",
			"Desktop launches your default Relapse profile via relapse-launcher",
			["Desktop", "Browser"],
		],
	],
	Relapse: [
		[
			"redirectOutput",
			"Redirect script output to Console",
			"Capture print, warn, info, and runtime errors via relapsegtk.session.v2",
		],
	],
	Accessibility: [
		["reduce", "Reduced motion", "Disable transitions, page animations, and particles"],
		["focus", "Focus indicators", "Emphasize keyboard-focused controls"],
		["contrast", "Higher contrast", "Brighten secondary labels and borders"],
	],
};

const sectionIcons: Record<string, typeof Palette> = {
	Appearance: Palette,
	Background: Image,
	Extensions: Sparkles,
	Editor: CodeXml,
	Performance: Gauge,
	Plugins: Puzzle,
	Workspace: Folder,
	Hotkeys: Keyboard,
	Behavior: SlidersHorizontal,
	Relapse: Terminal,
	Accessibility,
};

export const labels: Record<string, string> = {
	palette: "Command palette",
	new: "New script",
	open: "Open file",
	save: "Save",
	as: "Save as",
	close: "Close tab",
	split: "Toggle side editor",
	sidebar: "Toggle explorer",
	output: "Toggle output",
	settings: "Settings",
	home: "Home",
	editor: "Editor",
	online: "Online Script Hub",
	clients: "Clients",
	format: "Format Luau script",
	zoomIn: "Increase editor font size",
	zoomOut: "Decrease editor font size",
	zoomReset: "Reset font size (11.92 px)",
	execute: "Execute active script",
};

const pluginMeta: [keyof PluginMap, string, string][] = [
	[
		"git",
		"Git Integration",
		"Run status, diff, log, stage, commit, pull, and push on local workspace folders",
	],
	[
		"github",
		"GitHub Explorer",
		"Search public Luau repos, browse trees, and import raw GitHub/Gist scripts",
	],
	[
		"hub",
		"Online Script Hub",
		"Show the Online nav tab with curated Roblox Luau modules and templates",
	],
	[
		"tools",
		"Luau Tools & Formatter",
		"Block-aware Luau formatter, comment stripper, script analyzer, and service snippets",
	],
	[
		"showcase",
		"Showcase Utilities",
		"Workspace demo writer and ModuleScript scaffolding shortcuts",
	],
	[
		"autoexec",
		"Autoexecute Queue",
		"Persistent list of saved .lua/.luau script paths in the sidebar",
	],
];

function SettingSlider({
	id,
	value,
	range,
	update,
}: {
	id: string;
	value: number;
	range: [number, number, number];
	update: (n: number) => void;
}) {
	const [preview, showPreview] = useState<number | null>(null);
	const dragging = useRef<number | null>(null);
	const scale = id === "scale";
	const decimal = id === "size";
	const displayed = preview ?? value;

	function valueAt(e: PointerEvent<HTMLInputElement>) {
		const input = e.currentTarget;
		const bounds = input.getBoundingClientRect();
		const [min, max, step] = range;
		const radius = (8 * bounds.width) / input.offsetWidth;
		const fraction =
			(e.clientX - bounds.left - radius) / (bounds.width - 2 * radius);
		const raw =
			min +
			Math.round((Math.max(0, Math.min(1, fraction)) * (max - min)) / step) *
				step;
		return decimal ? Math.round(raw * 100) / 100 : raw;
	}

	function finish(pointerId: number, next?: number) {
		if (pointerId !== dragging.current) return;
		dragging.current = null;
		showPreview(null);
		if (next !== undefined) update(next);
	}

	const unit =
		scale || id === "opacity" || id === "surfaceOpacity" || id === "bgOpacity" || id === "bgDim"
			? "%"
			: id === "lintDelay"
				? " ms"
				: id === "blur" ||
					  id === "bgBlur" ||
					  id === "size" ||
					  id === "lineHeight" ||
					  id === "radius"
					? " px"
					: "";

	return (
		<div className="row sliderWrap">
			{id === "radius" && (
				<div className="row quickRadius">
					{[
						["Sharp", 0],
						["Crisp", 6],
						["Round", 10],
						["Soft", 14],
					].map(([lbl, v]) => (
						<button
							key={String(lbl)}
							type="button"
							className={value === v ? "selected" : ""}
							onClick={() => update(Number(v))}
						>
							{lbl}
						</button>
					))}
				</div>
			)}
			<input
				id={id}
				type="range"
				min={range[0]}
				max={range[1]}
				step={decimal ? 0.04 : range[2]}
				value={displayed}
				style={
					{
						"--fill":
							((displayed - range[0]) / (range[1] - range[0])) * 100 + "%",
					} as React.CSSProperties
				}
				aria-valuetext={displayed + unit}
				onPointerDown={(e) => {
					if (!scale || !e.isPrimary || e.button !== 0) return;
					e.preventDefault();
					e.currentTarget.focus({ preventScroll: true });
					e.currentTarget.setPointerCapture(e.pointerId);
					showPreview(valueAt(e));
					dragging.current = e.pointerId;
				}}
				onPointerMove={(e) => {
					if (e.pointerId === dragging.current) showPreview(valueAt(e));
				}}
				onChange={(e) => {
					const next = e.currentTarget.valueAsNumber;
					if (dragging.current === null) update(next);
					else showPreview(next);
				}}
				onPointerUp={(e) => {
					if (e.pointerId === dragging.current) finish(e.pointerId, valueAt(e));
				}}
				onPointerCancel={(e) => finish(e.pointerId)}
				onLostPointerCapture={(e) =>
					finish(e.pointerId, e.currentTarget.valueAsNumber)
				}
			/>
			{(id === "blur" || id === "opacity") && (
				<div className="sheet glassSample" aria-hidden="true">
					<b>Menus and pop-ups</b>
					<small>look like this</small>
				</div>
			)}
			{decimal ? (
				<div className="row exactSize">
					<input
						type="number"
						className="numInput"
						min={range[0]}
						max={range[1]}
						step="0.01"
						value={displayed}
						onChange={(e) => {
							const n = Number(e.target.value);
							if (Number.isFinite(n) && n >= range[0] && n <= range[1])
								update(n);
						}}
					/>
					<button
						type="button"
						className="miniReset"
						title="Reset to 11.92 px"
						onClick={() => update(11.92)}
					>
						11.92
					</button>
				</div>
			) : (
				<code>
					{displayed}
					{unit}
				</code>
			)}
		</div>
	);
}

export const Settings = memo(function Settings({
	p,
	set,
	folder,
	pick,
	reset,
	clear,
	back,
	restore,
	notify,
	onOpenRelapseDir,
}: {
	p: Prefs;
	set: (patch: Partial<Prefs>) => void;
	folder: string;
	pick: () => void;
	reset: () => void;
	clear: () => void;
	back: () => void;
	restore: () => void;
	notify: (msg: string, kind?: string) => void;
	onOpenRelapseDir?: (kind: "workspace" | "autoexec") => void;
}) {
	const [section, select] = useState("Appearance"),
		[query, search] = useState(""),
		[capture, record] = useState(""),
		[error, fail] = useState("");
	const [relapseCfg, setRelapseCfg] = useState<io.RelapseConfig | null>(null);
	const [relapseProfiles, setRelapseProfiles] = useState<io.ProfileRecord[]>(
		[],
	);

	useEffect(() => {
		if (!io.native) return;
		Promise.all([
			io.relapseConfigGet(p.launcherPath),
			io.relapseProfilesList(),
		])
			.then(([cfg, profs]) => {
				setRelapseCfg(cfg);
				setRelapseProfiles(profs);
			})
			.catch(() => {});
	}, [p.launcherPath]);

	async function patchRelapseConfig(patch: io.RelapseConfigPatch) {
		try {
			const updated = await io.relapseConfigSet(patch, p.launcherPath);
			setRelapseCfg(updated);
			notify("Relapse configuration saved", "Success");
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	const matches = (s: string) =>
		s.toLowerCase().includes(query.trim().toLowerCase());

	async function exportSettings() {
		try {
			await io.copy(JSON.stringify(p, null, 2));
			notify("All settings copied as JSON", "Success");
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	function importSettings() {
		const raw = window.prompt("Paste exported Relapse settings JSON:");
		if (!raw?.trim()) return;
		try {
			const parsed = JSON.parse(raw);
			const next = migratePrefs(parsed, p.launch);
			set(next);
			notify("Settings imported successfully", "Success");
		} catch {
			notify("Invalid settings JSON.", "Error");
		}
	}

	return (
		<div className="settings sheet row">
			<aside>
				<h2>Settings</h2>

				<label className="input">
					<Search />
					<input
						placeholder="Search settings…"
						value={query}
						onChange={(e) => {
							search(e.target.value);
							e.target
								.closest(".settings")
								?.querySelector(".scroll")
								?.scrollTo(0, 0);
						}}
					/>
				</label>
				{Object.keys(sections).map((s) => {
					const Icon = sectionIcons[s] || SlidersHorizontal;
					return (
						<button
							type="button"
							key={s}
							className={section === s && !query ? "selected" : ""}
							onClick={() => {
								select(s);
								search("");
							}}
						>
							<Icon />
							{s}
						</button>
					);
				})}
				<div className="grow" />
				<button type="button" onClick={back}>
					<ArrowLeft /> Back to editor
				</button>
				<button type="button" onClick={restore}>
					<RotateCcw />
					Restore defaults
				</button>
			</aside>
			<div className="grow scroll" key={section}>
				<div className="options">
					{Object.entries(sections)
						.filter(([s]) => query || s === section)
						.map(([s, fields]) => {
							const rows = fields.filter((f) => matches(s + " " + f.join(" ")));
							const keys =
								s === "Hotkeys"
									? Object.keys(p.keys).filter((k) =>
											matches(s + " " + (labels[k] || k) + " " + p.keys[k]),
										)
									: [];
							const workspace =
								s === "Workspace" &&
								matches("Workspace Default script folder Recent files Export Import");
							const showBgPicker =
								s === "Background" &&
								matches("Background Wallpaper Image GIF Holiday Preset");
							const showExt =
								s === "Extensions" &&
								matches("Extensions Custom Theme JSON Import Export");
							const showPlugins =
								s === "Plugins" &&
								matches("Plugins Git GitHub Online Tools Formatter Showcase Autoexecute");
							const showProfile =
								s === "Behavior" && matches("Behavior Roblox username profile");
							const showRelapse =
								s === "Relapse" &&
								matches(
									"Relapse Backend Launcher Profile Workspace Autoexec RakNet Socket Output Redirect",
								);

							if (
								!rows.length &&
								!keys.length &&
								!workspace &&
								!showBgPicker &&
								!showExt &&
								!showPlugins &&
								!showProfile &&
								!showRelapse
							)
								return null;

							return (
								<section key={s}>
									<div className="sectionHead row">
										<h2>
											{s === "Extensions"
												? "Theme Extensions"
												: s === "Background"
													? "Background & Holidays"
													: s === "Performance"
														? "Animations & Performance"
														: s}
										</h2>
										<div className="grow" />
										<small>Saved automatically</small>
									</div>

									{showBgPicker && (
										<>
											<WallpaperPicker p={p} set={set} notify={notify} />
											<div className="option">
												<div>
													Apply today&apos;s seasonal holiday theme
													<small>
														Quickly switch to the theme matching the current
														time of year
													</small>
												</div>
												<button
													type="button"
													onClick={() => {
														const id = seasonalThemeId();
														set({
															theme: id,
															holidayFx: true,
															bgMode: "holiday",
															surfaceOpacity: Math.min(p.surfaceOpacity, 86),
														});
														notify(`Applied seasonal theme (${id})`, "Success");
													}}
												>
													<Sparkles />
													Apply Seasonal
												</button>
											</div>
										</>
									)}

									{showExt && (
										<ThemeExtensionsPanel p={p} set={set} notify={notify} />
									)}

									{showPlugins &&
										pluginMeta.map(([key, title, desc]) => (
											<label
												htmlFor={"plugin-" + key}
												className="option"
												key={key}
											>
												<div>
													{title}
													<small>{desc}</small>
												</div>
												<input
													id={"plugin-" + key}
													type="checkbox"
													checked={p.plugins[key]}
													onChange={() =>
														set({
															plugins: {
																...p.plugins,
																[key]: !p.plugins[key],
															},
														})
													}
												/>
											</label>
										))}

									{workspace && (
										<>
											<div className="option">
												<div>
													Default script folder<small>{folder}</small>
												</div>
												<button type="button" onClick={pick}>
													Choose folder
												</button>
												<button type="button" onClick={reset}>
													Starter
												</button>
											</div>
											<div className="option">
												<div>
													Recent history
													<small>Clear the recent script list</small>
												</div>
												<button type="button" onClick={clear}>
													Clear history
												</button>
											</div>
											<div className="option">
												<div>
													Settings backup
													<small>
														Export or import all preferences, themes, and
														hotkeys as JSON
													</small>
												</div>
												<button type="button" onClick={exportSettings}>
													<Download />
													Export JSON
												</button>
												<button type="button" onClick={importSettings}>
													<Upload />
													Import JSON
												</button>
											</div>
										</>
									)}

									{rows.map(([key, title, desc, range]) => {
										if (key === "theme")
											return (
												<ThemePicker
													key={key}
													p={p}
													set={set}
													notify={notify}
												/>
											);
										if (key === "accent")
											return <AccentPicker key={key} p={p} set={set} />;
										const v = p[key];
										const update = (value: string | number | boolean) => {
											const patch: Partial<Prefs> = { [key]: value };
											if (key === "lineNumberMode") {
												patch.numbers = value !== "off";
											}
											if (key === "surfaceOpacity") {
												Object.assign(patch, transparency(p, Number(value)));
											}
											set(patch);
										};
										return (
											<label htmlFor={key} className="option" key={key}>
												<div>
													{title}
													<small>{desc}</small>
												</div>
												{typeof v === "boolean" ? (
													<input
														id={key}
														type="checkbox"
														checked={v}
														onChange={() => update(!v)}
													/>
												) : typeof v === "number" &&
													range &&
													typeof range[0] === "number" ? (
													<SettingSlider
														id={key}
														value={v}
														range={range as [number, number, number]}
														update={update}
													/>
												) : (
													<select
														id={key}
														value={String(v)}
														onChange={(e) => update(e.target.value)}
													>
														{range?.map((o) => (
															<option key={o} value={o}>
																{o}
															</option>
														))}
													</select>
												)}
											</label>
										);
									})}

									{showProfile && (
										<div className="option">
											<div>
												Roblox profile username
												<small>
													Fallback public username for avatar lookup
												</small>
											</div>
											<label className="input profileInput">
												<input
													value={p.robloxUser}
													onChange={(e) => set({ robloxUser: e.target.value })}
													placeholder="piercedmyheart4z"
												/>
											</label>
										</div>
									)}

									{showRelapse && (
										<>
											<div className="option">
												<div>
													Relapse launcher path
													<small>
														{relapseCfg
															? relapseCfg.launcherExists
																? `Detected: ${relapseCfg.launcherPath}`
																: `Not found at ${relapseCfg.launcherPath}`
															: "Defaults to ~/.local/bin/relapse-launcher"}
													</small>
												</div>
												<label className="input profileInput">
													<input
														value={p.launcherPath}
														onChange={(e) =>
															set({ launcherPath: e.target.value })
														}
														placeholder="~/.local/bin/relapse-launcher"
													/>
												</label>
											</div>
											{relapseCfg && (
												<>
													<div className="option">
														<div>
															Default Relapse profile
															<small>
																Saved in ~/.config/relapse/config.json
															</small>
														</div>
														<select
															value={relapseCfg.defaultProfile}
															onChange={(e) =>
																patchRelapseConfig({
																	defaultProfile: e.target.value,
																})
															}
														>
															{relapseProfiles.map((pr) => (
																<option key={pr.name} value={pr.name}>
																	{pr.name}
																</option>
															))}
														</select>
													</div>
													<div className="option">
														<div>
															Relapse workspace folder
															<small>{relapseCfg.workspace}</small>
														</div>
														{onOpenRelapseDir && (
															<button
																type="button"
																onClick={() => onOpenRelapseDir("workspace")}
															>
																Open in Explorer
															</button>
														)}
													</div>
													<div className="option">
														<div>
															Relapse autoexec folder
															<small>{relapseCfg.autoexec}</small>
														</div>
														{onOpenRelapseDir && (
															<button
																type="button"
																onClick={() => onOpenRelapseDir("autoexec")}
															>
																Open in Explorer
															</button>
														)}
													</div>
													<label htmlFor="relapse-raknet" className="option">
														<div>
															Enable RakNet
															<small>
																Updates raknet.enabled in Relapse global config
															</small>
														</div>
														<input
															id="relapse-raknet"
															type="checkbox"
															checked={relapseCfg.raknetEnabled}
															onChange={() =>
																patchRelapseConfig({
																	raknetEnabled: !relapseCfg.raknetEnabled,
																})
															}
														/>
													</label>
												</>
											)}
										</>
									)}

									{!!keys.length && (
										<>
											<p>
												Click a binding and press a combination. Esc cancels.
											</p>
											{error && (
												<p className="error" role="alert">
													{error}
												</p>
											)}
											{keys.map((k) => (
												<div className="option" key={k}>
													{labels[k] || k}
													<div className="grow" />
													<button
														type="button"
														data-capture={capture === k}
														onClick={() => {
															record(k);
															fail("");
														}}
														onBlur={() => record("")}
														onKeyDown={(e) => {
															if (capture !== k) return;
															e.preventDefault();
															e.stopPropagation();
															if (e.key === "Escape") return record("");
															const key = combo(e.nativeEvent);
															if (!key) return;
															if (!e.ctrlKey && !e.metaKey && !e.altKey)
																return fail("Include Ctrl, Command or Alt.");
															const conflict = Object.keys(p.keys).find(
																(other) => other !== k && p.keys[other] === key,
															);
															if (conflict)
																return fail(
																	"Already used by " +
																		(labels[conflict] || conflict),
																);
															if (
																[
																	"Ctrl+C",
																	"Ctrl+V",
																	"Ctrl+X",
																	"Ctrl+A",
																	"Ctrl+F",
																	"Ctrl+H",
																	"Ctrl+Z",
																	"Ctrl+Y",
																].includes(key)
															)
																return fail("Reserved editor shortcut");
															set({ keys: { ...p.keys, [k]: key } });
															record("");
															fail("");
														}}
													>
														{capture === k ? "Press keys…" : p.keys[k]}
													</button>
												</div>
											))}
											<button
												type="button"
												onClick={() => {
													set({ keys: defaults.keys });
													fail("");
												}}
											>
												Reset shortcuts
											</button>
										</>
									)}
								</section>
							);
						})}
					<p className="noresults">No matching settings</p>
				</div>
			</div>
		</div>
	);
});
