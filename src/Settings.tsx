import {
	Accessibility,
	ArrowLeft,
	BookMarked,
	CodeXml,
	Copy,
	Folder,
	Image,
	Keyboard,
	Paintbrush,
	Palette,
	Puzzle,
	RotateCcw,
	Search,
	SlidersHorizontal,
	Sparkles,
	Terminal,
	Upload,
	X,
} from "lucide-react";
import {
	Fragment,
	memo,
	type PointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import * as io from "./io";
import { Glider } from "./Motion";
import { Profiles } from "./Profiles";
import {
	choices,
	combo,
	defaults,
	glassState,
	importPrefs,
	ranges,
	shortcutError,
	type PluginMap,
	type Prefs,
	transparency,
} from "./state";
import {
	allThemes,
	seasonalThemeId,
	themeCategories,
	themeCategory,
	themeFor,
} from "./themes";
import {
	AccentPicker,
	GlassModes,
	ThemeExtensionsPanel,
	ThemePicker,
	WallpaperPicker,
} from "./ThemePicker";

type Field = [keyof Prefs, string, string];
const glassFields: Field[] = [
	["surfaceOpacity", "Window opacity", "Editor, console and panels"],
	["bgBlur", "Wallpaper blur", "Soften the background image"],
	["opacity", "Menu opacity", "Pop-ups and notifications"],
	["blur", "Menu blur", "Behind menus and overlays"],
];
const sections: Record<string, Record<string, Field[]>> = {
	Themes: {
		Colors: [
			["theme", "Color theme", "Light, dark, live, holiday and custom themes"],
			["accent", "Accent color", "Highlights, selection and cursor"],
		],
	},
	Appearance: {
		"Motion & texture": [
			[
				"animPreset",
				"UI animations",
				"Choose how menus, tabs and panels move.",
			],
			[
				"filmGrain",
				"Film grain",
				"Add a fine, static texture across the window.",
			],
			[
				"grainStrength",
				"Grain strength",
				"Adjust the visibility of the texture.",
			],
			["liveEffects", "Live backgrounds", "Animate scenes in Live themes."],
			[
				"liveStrength",
				"Scene intensity",
				"Adjust how strongly the scene shows through.",
			],
		],
		Layout: [
			[
				"scale",
				"Interface zoom",
				"Resize the interface when you release the slider.",
			],
			[
				"menuBar",
				"Show menu bar",
				"File, Edit, View and Run in the title bar.",
			],
			["tabWidth", "Tab width", "Set the maximum width of each script tab."],
			[
				"tabClose",
				"Tab close button",
				"Unsaved changes always keep their dot.",
			],
			[
				"sidebarSide",
				"Sidebar position",
				"Place the Explorer on the left or right.",
			],
			[
				"statusBar",
				"Status bar",
				"Show language, indentation and cursor position under each editor.",
			],
			[
				"shortcutHints",
				"Shortcut hints",
				"Show shortcuts when no scripts are open.",
			],
			["compactChrome", "Compact layout", "Use shorter toolbars and tabs."],
			[
				"floatingLayout",
				"Stronger dividers",
				"Increase contrast between panels.",
			],
			["radius", "Corner radius", "Round the corners of controls and panels."],
		],
	},
	Background: {
		Wallpaper: [
			["bgFit", "Image fit", "Choose how an image or GIF fills the window."],
			[
				"bgOpacity",
				"Wallpaper opacity",
				"Adjust the visibility of the background.",
			],
			["bgDim", "Wallpaper tint", "Tone down a busy background."],
		],
		Seasonal: [
			[
				"autoHoliday",
				"Seasonal themes",
				"Use a holiday theme at startup during special dates.",
			],
			[
				"holidayFx",
				"Holiday effects",
				"Show particles like snow or petals on holiday themes.",
			],
			[
				"holidayIntensity",
				"Effect density",
				"Choose how many particles appear.",
			],
		],
	},
	"Custom themes": {},
	General: {
		Startup: [
			["showHome", "Show Home at start", "Open Home when Relapse starts."],
			[
				"restore",
				"Restore workspace",
				"Restore your saved tabs and panel layout.",
			],
			[
				"splash",
				"Loading screen",
				"Show progress while opening the workspace.",
			],
			[
				"notify",
				"Notifications",
				"Show pop-ups for updates. Errors always appear.",
			],
			[
				"launch",
				"Launch Roblox",
				"Desktop launches your default Relapse profile via relapse-launcher",
			],
		],
		"Tabs & panels": [
			[
				"tabMotion",
				"Tab animations",
				"Adjust the speed and strength of tab switches.",
			],
			[
				"middleClickClose",
				"Middle-click to close",
				"Close a tab with the middle mouse button.",
			],
			[
				"doubleClickNewTab",
				"Double-click for a new tab",
				"Double-click empty tab bar space to start a draft.",
			],
			["sidebar", "Explorer", "Show the file tree and plugins."],
			["output", "Output panel", "Show the console and problems."],
			["split", "Split editor", "Open a new draft beside the active file."],
		],
	},
	"Editor profiles": {},
	Editor: {
		Typography: [
			[
				"font",
				"Font family",
				"Liberation Mono and JetBrains Mono are included.",
			],
			["size", "Font size", "Drag the slider or enter a value in pixels."],
			["lineHeight", "Line height", "Set the distance between lines of code."],
			["italicComments", "Italic comments", "Use italics for comments."],
			["ligatures", "Font ligatures", "Combine characters in supported fonts."],
		],
		Typing: [
			["indent", "Indentation", "Spaces per tab."],
			["wrap", "Word wrap", "Fit long lines within the editor."],
			[
				"autoClose",
				"Auto-close brackets and quotes",
				"Insert matching pairs as you type.",
			],
		],
		"Code display": [
			["syntax", "Editor colors", "Choose the syntax highlighting palette."],
			[
				"lineNumberMode",
				"Line numbers",
				"Show absolute or relative line numbers.",
			],
			["map", "Minimap", "Show a code overview in wide panes."],
			["bracketColors", "Bracket colors", "Color matching brackets in pairs."],
			["whitespace", "Whitespace", "Show spaces and tabs."],
			[
				"indentGuides",
				"Indent guides",
				"Mark indentation levels with vertical lines.",
			],
			[
				"stickyScroll",
				"Sticky scroll",
				"Keep enclosing block headers in view.",
			],
		],
		Cursor: [
			["cursorStyle", "Cursor style", "Choose the shape of the caret."],
			["cursorBlink", "Cursor blink", "Choose how the cursor blinks."],
			[
				"smoothCaret",
				"Smooth caret",
				"Animate cursor movement between positions.",
			],
		],
		Diagnostics: [
			["lint", "Linting", "Check Luau syntax and legacy scheduler calls."],
			[
				"lintDelay",
				"Lint delay",
				"Wait after typing before checking the file.",
			],
		],
	},
	"Files & saving": {
		Saving: [
			[
				"autoSave",
				"Auto-save",
				"Save changes to existing files. Drafts stay in memory.",
			],
			[
				"trimWhitespace",
				"Trim trailing whitespace",
				"Remove spaces and tabs at the end of each line on save.",
			],
			[
				"finalNewline",
				"Insert final newline",
				"End the file with a newline on save.",
			],
			[
				"confirmClose",
				"Confirm closing unsaved tabs",
				"Ask before discarding changes.",
			],
			["confirm", "Confirm clear", "Ask before clearing the editor."],
		],
		History: [
			["limit", "Recent files", "Choose how many files to keep in history."],
		],
	},
	Shortcuts: {},
	Accessibility: {
		Visibility: [
			["focus", "Stronger focus indicators", "Emphasize keyboard focus."],
			[
				"contrast",
				"Higher contrast",
				"Strengthen labels, borders and editor guides.",
			],
		],
		"Motion & performance": [
			[
				"reduce",
				"Reduced motion",
				"Disable transitions, blinking and particles.",
			],
			[
				"perfMode",
				"Performance mode",
				"Pause effects, minimap and sticky scroll. Check code less often.",
			],
		],
	},
	Plugins: {},
	Relapse: {
		Console: [
			[
				"redirectOutput",
				"Redirect script output to Console",
				"Capture print, warn, info, and runtime errors via relapsegtk.session.v2",
			],
		],
	},
};

const navGroups: Record<string, string> = {
	Themes: "Personalize",
	General: "Workspace",
	Accessibility: "System",
};
const choiceLabels: Record<string, string> = {
	hover: "On hover",
	bouncy: "Springy",
	delay: "After 1 second",
	blur: "On focus change",
	"line-thin": "Thin line",
	monospace: "System monospace",
	on: "On",
};
function optionLabel(value: string) {
	return choiceLabels[value] ?? value[0].toUpperCase() + value.slice(1);
}

const sectionIcons: Record<string, typeof Palette> = {
	Themes: Palette,
	Appearance: Paintbrush,
	Background: Image,
	"Custom themes": Sparkles,
	"Editor profiles": BookMarked,
	Editor: CodeXml,
	Plugins: Puzzle,
	"Files & saving": Folder,
	Shortcuts: Keyboard,
	General: SlidersHorizontal,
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
	disabled,
	value,
	range,
	update,
}: {
	id: string;
	disabled: boolean;
	value: number;
	range: [number, number, number];
	update: (n: number) => void;
}) {
	const [preview, showPreview] = useState<number | null>(null);
	const dragging = useRef<number | null>(null);
	const scale = id === "scale";
	const decimal = id === "size";
	const displayed = preview ?? value;
	const [draft, setDraft] = useState<string | null>(null);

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
		scale ||
		id === "grainStrength" ||
		id === "liveStrength" ||
		id === "opacity" ||
		id === "surfaceOpacity" ||
		id === "bgOpacity" ||
		id === "bgDim"
			? "%"
			: id === "lintDelay"
				? " ms"
				: id === "tabWidth" ||
						id === "blur" ||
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
							aria-pressed={value === v}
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
				step={range[2]}
				disabled={disabled}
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
						aria-label="Exact font size in pixels"
						min={range[0]}
						max={range[1]}
						step="0.01"
						value={draft ?? displayed}
						onChange={(e) => setDraft(e.currentTarget.value)}
						onBlur={(e) => {
							const n = e.currentTarget.valueAsNumber;
							if (Number.isFinite(n) && n >= range[0] && n <= range[1])
								update(n);
							setDraft(null);
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter") e.currentTarget.blur();
							if (e.key === "Escape") setDraft(null);
						}}
					/>
					<button
						type="button"
						className="miniReset"
						title={`Reset to ${defaults.size} px`}
						onClick={() => update(defaults.size)}
					>
						<RotateCcw />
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

function inactiveReason(key: keyof Prefs, p: Prefs) {
	if (key === "blur" && p.opacity === 100) return "Lower menu opacity first.";
	if (key === "bgBlur" && glassState(p).wallpaper && p.surfaceOpacity === 100)
		return "Lower window opacity first.";
	if (key === "grainStrength" && !p.filmGrain)
		return "Turn on film grain first.";
	if (key === "liveStrength" && !p.liveEffects)
		return "Turn on live backgrounds first.";
	if (
		(key === "liveEffects" || key === "liveStrength") &&
		(!p.motion || p.reduce || p.perfMode)
	)
		return "Paused by motion or performance settings.";
	if (
		p.perfMode &&
		[
			"blur",
			"bgBlur",
			"animPreset",
			"tabMotion",
			"holidayFx",
			"holidayIntensity",
			"smoothCaret",
			"map",
			"stickyScroll",
		].includes(key)
	)
		return "Paused by performance mode.";
	if (
		p.reduce &&
		[
			"animPreset",
			"tabMotion",
			"holidayFx",
			"holidayIntensity",
			"smoothCaret",
			"cursorBlink",
		].includes(key)
	)
		return "Paused by reduced motion.";
	if (
		!p.motion &&
		["holidayFx", "holidayIntensity", "smoothCaret", "tabMotion"].includes(key)
	)
		return "Turn on UI animations in Appearance first.";
	if (!p.holidayFx && key === "holidayIntensity")
		return "Turn on holiday effects first.";
	if (!p.lint && key === "lintDelay") return "Turn on linting first.";
	if (key === "bgFit" && p.bgMode !== "image")
		return "Choose Image / GIF in Background first.";
	if (
		["bgBlur", "bgOpacity", "bgDim"].includes(key) &&
		!glassState(p).wallpaper
	)
		return "Choose a wallpaper in Background first.";
	return "";
}

type SettingProps = { p: Prefs; set: (patch: Partial<Prefs>) => void };

const tabDescriptions: Record<string, string> = {
	off: "Switch instantly without movement.",
	subtle: "Move the tab indicator quickly with a light fade.",
	smooth: "Glide between tabs with a soft sweep of color.",
	expressive: "Use a longer slide and a more visible sweep of color.",
};

function SettingRow({ field, p, set }: SettingProps & { field: Field }) {
	const [key, title, desc] = field;
	const v = p[key];
	const range = ranges[key];
	const reason = inactiveReason(key, p);
	if (key === "tabMotion") {
		return (
			<div className="option tabMotionOption">
				<div>
					<span id="tabMotionLabel">{title}</span>
					<small id="tabMotionHint">
						{reason || tabDescriptions[p.tabMotion] || desc}
					</small>
				</div>
				<fieldset
					aria-labelledby="tabMotionLabel"
					aria-describedby="tabMotionHint"
					className="tabMotionPicker"
					disabled={!!reason}
				>
					{choices.tabMotion?.map((level) => (
						<label
							key={level}
							className={p.tabMotion === level ? "selected" : ""}
						>
							<input
								className="srOnly"
								type="radio"
								name="tabMotion"
								checked={p.tabMotion === level}
								onChange={() => set({ tabMotion: level })}
							/>
							{optionLabel(level)}
						</label>
					))}
					<Glider
						className="motionSample"
						target=".selected"
						watch={p.tabMotion}
					/>
				</fieldset>
			</div>
		);
	}
	const update = (value: string | number | boolean) => {
		const patch: Partial<Prefs> = { [key]: value };
		if (key === "lineNumberMode") patch.numbers = value !== "off";
		if (key === "animPreset") patch.motion = value !== "off";
		if (key === "surfaceOpacity")
			Object.assign(patch, transparency(p, Number(value)));
		set(patch);
	};
	return (
		<div className="option">
			<div>
				<label htmlFor={key}>{title}</label>
				<small>
					{reason ||
						(key === "lintDelay" && p.perfMode
							? "Performance mode waits at least 700 ms."
							: desc)}
				</small>
			</div>
			{typeof v === "boolean" ? (
				<input
					id={key}
					type="checkbox"
					disabled={!!reason}
					checked={v}
					onChange={() => update(!v)}
				/>
			) : typeof v === "number" && range ? (
				<SettingSlider
					id={key}
					disabled={!!reason}
					value={v}
					range={range}
					update={update}
				/>
			) : (
				<select
					id={key}
					value={String(v)}
					disabled={!!reason}
					onChange={(e) => update(e.target.value)}
				>
					{choices[key]?.map((o) => (
						<option key={o} value={o}>
							{optionLabel(o)}
						</option>
					))}
				</select>
			)}
		</div>
	);
}

function SettingsBackup({
	p,
	set,
	notify,
}: SettingProps & { notify: (msg: string, kind?: string) => void }) {
	const [draft, edit] = useState<string | null>(null);
	const [error, fail] = useState("");
	async function exportSettings() {
		try {
			await io.copy(JSON.stringify(p, null, 2));
			notify("All settings copied as JSON", "Success");
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}
	function apply() {
		try {
			set(importPrefs(draft ?? "", p));
			edit(null);
			fail("");
			notify("Settings imported", "Success");
		} catch (e) {
			fail(
				e instanceof SyntaxError
					? "Check the JSON syntax and try again."
					: String(e).replace(/^Error: /, ""),
			);
		}
	}
	return (
		<>
			<div className="option">
				<div>
					Settings backup
					<small>Copy preferences, themes and shortcuts as JSON.</small>
				</div>
				<button type="button" onClick={exportSettings}>
					<Copy /> Copy JSON
				</button>
				<button
					type="button"
					aria-expanded={draft !== null}
					onClick={() => {
						edit(draft === null ? "" : null);
						fail("");
					}}
				>
					<Upload /> Import JSON
				</button>
			</div>
			{draft !== null && (
				<div className="extCard">
					<label htmlFor="settings-json">
						Paste a backup. Values in it replace your current choices, including
						any theme list.
					</label>
					<textarea
						className="jsonBox"
						id="settings-json"
						rows={5}
						value={draft}
						onChange={(e) => {
							edit(e.target.value);
							fail("");
						}}
					/>
					{error && (
						<div className="error" role="alert">
							{error}
						</div>
					)}
					<div className="row">
						<button type="button" onClick={() => edit(null)}>
							Cancel
						</button>
						<button
							className="primary"
							type="button"
							disabled={!draft.trim()}
							onClick={apply}
						>
							Apply settings
						</button>
					</div>
				</div>
			)}
		</>
	);
}

export const Settings = memo(function Settings({
	p,
	desktopBlurAvailable,
	initialSection,
	backLabel,
	saveStatus,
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
	desktopBlurAvailable: boolean | null;
	saveStatus: string;
	initialSection?: string;
	backLabel: string;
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
	const [section, select] = useState(initialSection ?? "Themes"),
		[query, search] = useState(""),
		[capture, record] = useState(""),
		[error, fail] = useState("");
	const [relapseCfg, setRelapseCfg] = useState<io.RelapseConfig | null>(null);
	const [relapseProfiles, setRelapseProfiles] = useState<io.ProfileRecord[]>(
		[],
	);

	useEffect(() => {
		if (!io.native) return;
		Promise.all([io.relapseConfigGet(p.launcherPath), io.relapseProfilesList()])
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

	const searchRef = useRef<HTMLInputElement>(null);
	useEffect(() => {
		searchRef.current?.focus();
	}, []);
	const scrolling = useRef<HTMLDivElement>(null);
	const filter = query.trim().toLowerCase();
	const words = filter.split(/\s+/);
	const matches = (text: string) =>
		words.every((word) => text.toLowerCase().includes(word));
	function changeQuery(value: string) {
		search(value);
		scrolling.current?.scrollTo(0, 0);
	}
	function clearSearch() {
		changeQuery("");
		searchRef.current?.focus();
	}
	const seasonal = themeFor(seasonalThemeId());
	const showWallpaperBlur =
		glassState(p).wallpaper ||
		(filter && matches("Background wallpaper blur bgBlur"));

	return (
		<div className="settings sheet row">
			<aside aria-label="Settings categories">
				<h2>Settings</h2>

				<div className="input">
					<Search />
					<input
						ref={searchRef}
						aria-label="Search settings"
						placeholder="Search settings…"
						value={query}
						onChange={(e) => changeQuery(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Escape") query ? clearSearch() : back();
						}}
					/>
					{query && (
						<button
							type="button"
							onClick={clearSearch}
							aria-label="Clear settings search"
						>
							<X />
						</button>
					)}
				</div>
				{Object.keys(sections).map((s) => {
					const Icon = sectionIcons[s] || SlidersHorizontal;
					return (
						<Fragment key={s}>
							{navGroups[s] && <h3>{navGroups[s]}</h3>}
							<button
								type="button"
								aria-current={section === s && !filter ? "page" : undefined}
								className={section === s && !filter ? "selected" : ""}
								onClick={() => {
									select(s);
									changeQuery("");
								}}
							>
								<Icon />
								{s}
							</button>
						</Fragment>
					);
				})}
				<div className="grow" />
				<button type="button" onClick={back}>
					<ArrowLeft /> {backLabel} <kbd>Esc</kbd>
				</button>
			</aside>
			<div ref={scrolling} className="grow scroll" key={section}>
				<div className="options">
					<div className="sectionHead row">
						<h2 className="grow">{filter ? "Search results" : section}</h2>
						{section !== "Custom themes" && (
							<small role="status">{saveStatus}</small>
						)}
					</div>
					{Object.entries(sections)
						.filter(([s]) => filter || s === section)
						.map(([s, fields]) => {
							const themeHits =
								s === "Themes" && filter
									? allThemes(p.customThemes).filter((t) =>
											matches(
												`themes ${t.name} ${t.category} ${themeCategories[themeCategory(t)]}`,
											),
										)
									: [];
							const groups = Object.entries(fields)
								.map(([group, fields]) => ({
									group,
									rows: fields.filter(([key, title, desc]) => {
										if (
											!filter &&
											key.startsWith("bg") &&
											inactiveReason(key, p) &&
											(key === "bgFit" ||
												["none", "desktop"].includes(p.bgMode))
										)
											return false;
										if (key === "theme" && themeHits.length) return true;
										return matches(
											[
												s,
												group,
												key,
												title,
												desc,
												choices[key]?.map(optionLabel).join(" "),
											].join(" "),
										);
									}),
								}))
								.filter((g) => g.rows.length);
							const keys =
								s === "Shortcuts"
									? Object.keys(p.keys).filter((k) =>
											matches(
												"Keyboard shortcuts hotkeys " +
													(labels[k] || k) +
													" " +
													p.keys[k],
											),
										)
									: [];
							const showFolder =
								s === "Files & saving" &&
								matches(
									"Files & saving workspace default script folder choose folder starter",
								);
							const showProfiles =
								s === "Editor profiles" &&
								matches(
									"Editor profiles save current settings snapshot apply update layout",
								);
							const showHistory =
								s === "Files & saving" &&
								matches("Files & saving recent history clear history");
							const backup =
								s === "General" &&
								matches(
									"General settings backup export import copy JSON preferences",
								);
							const showReset =
								s === "General" &&
								matches("General settings reset restore defaults");
							const showBgPicker =
								s === "Background" &&
								matches(
									"Background mode Wallpaper Image GIF Holiday Preset solid desktop upload url",
								);
							const showGlass =
								(s === "Background" && !filter) ||
								(s === "Themes" &&
									matches(
										`Themes appearance background glass transparency solid transparent clear frosted desktop surface opacity overlay ${glassFields.flat().join(" ")}`,
									));
							const showSeasonal =
								s === "Background" &&
								seasonal.holiday &&
								matches(`Background apply seasonal theme ${seasonal.name}`);
							const showExt =
								s === "Custom themes" &&
								matches(
									"Extensions create custom themes JSON import export VS Code syntax colors keywords variables numbers comments functions muted text selection types properties constants built-ins strings",
								);
							const plugins =
								s === "Plugins"
									? pluginMeta.filter((row) =>
											matches("Plugins " + row.join(" ")),
										)
									: [];
							const showRelapse =
								s === "Relapse" &&
								matches(
									"Relapse Backend Launcher Profile Workspace Autoexec RakNet Socket Output Redirect",
								);

							if (
								!groups.length &&
								!showProfiles &&
								!keys.length &&
								!showFolder &&
								!showHistory &&
								!backup &&
								!showReset &&
								!showSeasonal &&
								!showBgPicker &&
								!showGlass &&
								!showExt &&
								!plugins.length &&
								!showRelapse
							)
								return null;

							return (
								<section key={s}>
									{filter && <h3 className="groupTitle">{s}</h3>}
									{showProfiles && <Profiles p={p} set={set} notify={notify} />}

									{showBgPicker && (
										<WallpaperPicker p={p} set={set} notify={notify} />
									)}
									{showGlass && (
										<div className="glassPanel">
											<GlassModes
												p={p}
												set={set}
												desktopBlurAvailable={desktopBlurAvailable}
											/>
											<div className="glassControls">
												{glassFields.map((field) =>
													field[0] !== "bgBlur" || showWallpaperBlur ? (
														<SettingRow
															key={field[0]}
															field={field}
															p={p}
															set={set}
														/>
													) : null,
												)}
											</div>
										</div>
									)}

									{showExt && (
										<ThemeExtensionsPanel p={p} set={set} notify={notify} />
									)}

									{plugins.map(([key, title, desc]) => (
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

									{showFolder && (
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
									)}
									{!filter && s === "Editor" && (
										<div
											className="fontSample"
											style={{
												fontFamily:
													p.font === "monospace"
														? "monospace"
														: `"${p.font}", monospace`,
												fontSize: p.size,
												lineHeight: p.lineHeight + "px",
											}}
										>
											<div
												style={{
													fontStyle: p.italicComments ? "italic" : "normal",
												}}
											>
												-- Editor preview
											</div>
											<span>local</span> greeting = <b>"Hello, world!"</b>
										</div>
									)}
									{groups.map(({ group, rows }) => (
										<Fragment key={group}>
											{!filter && group !== "Colors" && (
												<h3 className="groupTitle">{group}</h3>
											)}
											{rows.map((field) => {
												const key = field[0];
												if (key === "theme")
													return (
														<ThemePicker
															key={key}
															p={p}
															set={set}
															results={
																themeHits.length &&
																themeHits.length <
																	allThemes(p.customThemes).length
																	? themeHits
																	: undefined
															}
														/>
													);
												if (key === "accent")
													return <AccentPicker key={key} p={p} set={set} />;
												return (
													<SettingRow key={key} field={field} p={p} set={set} />
												);
											})}
										</Fragment>
									))}
									{showSeasonal && (
										<div className="option">
											<div>
												Today’s seasonal theme
												<small>Apply {seasonal.name} and its wallpaper.</small>
											</div>
											<button
												type="button"
												onClick={() =>
													set({
														theme: seasonal.id,
														accent: seasonal.accent,
														bgMode: "holiday",
														surfaceOpacity: Math.min(p.surfaceOpacity, 86),
													})
												}
											>
												<Sparkles /> Apply theme
											</button>
										</div>
									)}
									{showHistory && (
										<div className="option">
											<div>
												Recent history
												<small>Clear the recent script list</small>
											</div>
											<button type="button" onClick={clear}>
												Clear history
											</button>
										</div>
									)}
									{backup && !filter && (
										<h3 className="groupTitle">Backup &amp; reset</h3>
									)}
									{backup && <SettingsBackup p={p} set={set} notify={notify} />}
									{showReset && (
										<div className="option">
											<div>
												Restore defaults
												<small>
													Reset preferences, shortcuts and the folder. Keep
													custom themes.
												</small>
											</div>
											<button type="button" onClick={restore}>
												<RotateCcw /> Restore defaults
											</button>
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
											{keys.map((k) => (
												<div className="option shortcutRow" key={k}>
													<div>
														{labels[k] || k}
														{error && capture === k && (
															<small className="error" role="alert">
																{error}
															</small>
														)}
													</div>
													<button
														type="button"
														aria-label={`${labels[k] || k}: ${capture === k ? "Press keys" : p.keys[k]}`}
														data-capture={capture === k}
														onClick={(e) => {
															e.currentTarget.focus();
															record(k);
															fail("");
														}}
														onBlur={() => record("")}
														onKeyDown={(e) => {
															if (
																capture !== k ||
																e.nativeEvent.isComposing ||
																e.repeat ||
																e.getModifierState("AltGraph")
															)
																return;
															if (e.key === "Tab") return record("");
															e.preventDefault();
															e.stopPropagation();
															if (e.key === "Escape") return record("");
															const key = combo(e.nativeEvent);
															if (!key) return;
															const issue = shortcutError(
																p.keys,
																k,
																key,
																labels,
															);
															if (issue) return fail(issue);
															set({ keys: { ...p.keys, [k]: key } });
															if (filter) searchRef.current?.focus();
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
					<div className="noresults" role="status">
						<Search />
						<strong>No matching settings</strong>
						<button type="button" onClick={clearSearch}>
							Clear search
						</button>
					</div>
				</div>
			</div>
		</div>
	);
});
