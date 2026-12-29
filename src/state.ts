import { parseThemeExtension, type ThemeDef, themeFor } from "./themes.ts";

export const shortcuts: Record<string, string> = {
	palette: "Ctrl+K",
	new: "Ctrl+N",
	open: "Ctrl+O",
	save: "Ctrl+S",
	as: "Ctrl+Shift+S",
	close: "Ctrl+W",
	split: "Ctrl+\\",
	sidebar: "Ctrl+B",
	output: "Ctrl+J",
	settings: "Ctrl+,",
	home: "Ctrl+Shift+H",
	editor: "Ctrl+Shift+E",
	online: "Ctrl+Shift+O",
	clients: "Ctrl+Shift+C",
	format: "Alt+Shift+F",
	zoomIn: "Ctrl+=",
	zoomOut: "Ctrl+-",
	zoomReset: "Ctrl+0",
	execute: "Ctrl+Enter",
};

export type PluginMap = {
	git: boolean;
	github: boolean;
	hub: boolean;
	tools: boolean;
	showcase: boolean;
	autoexec: boolean;
};

export const defaults = {
	// Appearance & Glass
	theme: "Relapse",
	accent: "#ff6383",
	filmGrain: false,
	grainStrength: 25,
	liveEffects: true,
	liveStrength: 55,
	menuBar: true,
	tabWidth: 180,
	tabClose: "always",
	sidebarSide: "left",
	statusBar: true,
	shortcutHints: true,
	surfaceOpacity: 100,
	desktopBlur: true,
	opacity: 94,
	blur: 14,
	radius: 8,
	floatingLayout: false,
	compactChrome: true,
	scale: 100,

	// Background & Holiday
	bgMode: "none",
	seeThrough: true,
	bgPreset: "softmesh",
	bgImage: "",
	bgFit: "cover",
	bgOpacity: 55,
	bgBlur: 0,
	bgDim: 12,
	holidayFx: true,
	holidayIntensity: "normal",
	autoHoliday: false,

	// Animations & Performance
	motion: true,
	animPreset: "smooth",
	tabMotion: "subtle",
	perfMode: false,
	lintDelay: 350,

	// Editor (Liberation Mono 11.92px / 18px line-height / italic comments)
	font: "Liberation Mono",
	size: 11.92,
	lineHeight: 18,
	italicComments: true,
	ligatures: false,
	indent: 4,
	wrap: false,
	map: true,
	numbers: true,
	lineNumberMode: "on",
	lint: true,
	syntax: "Relapse",
	cursorStyle: "line",
	cursorBlink: "smooth",
	smoothCaret: true,
	bracketColors: true,
	whitespace: "none",
	indentGuides: true,
	stickyScroll: false,
	autoClose: true,

	// Workspace & QOL
	showHome: true,
	restore: true,
	sidebar: true,
	output: true,
	split: false,
	width: 202,
	height: 146,
	limit: 10,
	autoSave: "off",
	trimWhitespace: false,
	finalNewline: false,
	middleClickClose: true,
	doubleClickNewTab: true,

	// Behavior & Roblox
	splash: false,
	confirm: true,
	confirmClose: true,
	notify: true,
	launch: "Desktop",
	redirectOutput: true,
	launcherPath: "",

	// Accessibility
	reduce: false,
	focus: true,
	contrast: false,

	// Extensions & Plugins
	plugins: {
		git: true,
		github: true,
		hub: true,
		tools: true,
		showcase: true,
		autoexec: true,
	} as PluginMap,
	customThemes: [] as ThemeDef[],
	keys: shortcuts,
};

export type Prefs = typeof defaults;

export const ranges: Partial<Record<keyof Prefs, [number, number, number]>> = {
	scale: [85, 115, 5],
	grainStrength: [0, 100, 1],
	liveStrength: [0, 100, 1],
	tabWidth: [100, 280, 5],
	radius: [0, 18, 1],
	surfaceOpacity: [15, 100, 1],
	opacity: [55, 100, 1],
	blur: [0, 36, 1],
	bgOpacity: [5, 100, 1],
	bgBlur: [0, 30, 1],
	bgDim: [0, 85, 1],
	size: [9, 24, 0.01],
	lineHeight: [12, 36, 1],
	indent: [1, 8, 1],
	lintDelay: [150, 1500, 50],
	limit: [1, 25, 1],
};

export const choices: Partial<Record<keyof Prefs, string[]>> = {
	sidebarSide: ["left", "right"],
	tabClose: ["hover", "always", "hidden"],
	bgMode: ["none", "desktop", "preset", "image", "holiday"],
	bgFit: ["cover", "contain", "repeat", "center"],
	holidayIntensity: ["subtle", "normal", "festive"],
	font: [
		"Liberation Mono",
		"JetBrains Mono",
		"Fira Code",
		"Cascadia Code",
		"Consolas",
		"Menlo",
		"monospace",
	],
	lineNumberMode: ["on", "relative", "off"],
	syntax: ["Relapse", "Monaco"],
	cursorStyle: ["line", "block", "underline", "line-thin"],
	cursorBlink: ["smooth", "blink", "phase", "expand", "solid"],
	whitespace: ["none", "selection", "boundary", "all"],
	animPreset: ["smooth", "snappy", "bouncy", "minimal", "off"],
	tabMotion: ["off", "subtle", "smooth", "expressive"],
	autoSave: ["off", "delay", "blur"],
	launch: ["Desktop", "Browser"],
};

export function shortcutError(
	keys: Prefs["keys"],
	action: string,
	key: string,
	labels: Record<string, string> = {},
) {
	if (!/^(Ctrl\+|Alt\+).+/.test(key)) return "Include Ctrl, Command or Alt.";
	const button = key.replace(/^(?:Ctrl\+(?:Alt\+)?|Alt\+)(?:Shift\+)?/, "");
	if (
		!(button.length === 1 && button === button.toUpperCase()) &&
		!/^(?:F(?:[1-9]|1\d|2[0-4])|Enter|Delete|Backspace|Insert|Home|End|PageUp|PageDown|Arrow(?:Up|Down|Left|Right))$/.test(
			button,
		)
	)
		return "Choose a letter, number, symbol or navigation key.";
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
			"Ctrl+M",
			"Ctrl+Shift+Z",
		].includes(key)
	)
		return "Reserved editor shortcut.";
	const conflict = Object.keys(keys).find(
		(other) => other !== action && keys[other] === key,
	);
	return conflict ? `Already used by ${labels[conflict] || conflict}.` : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Stored preferences recover invalid fields; explicit imports reject the whole patch. */
function readPrefs(
	src: Record<string, unknown>,
	base: Prefs,
	strict: boolean,
): Prefs {
	const next = { ...base };
	function invalid(key: string) {
		if (strict) throw Error(`Invalid setting: ${key}. No changes applied.`);
	}
	for (const key of Object.keys(defaults) as (keyof Prefs)[]) {
		if (!Object.hasOwn(src, key)) continue;
		const v = src[key];
		if (key === "keys" || key === "plugins") {
			if (!isRecord(v)) {
				invalid(key);
				continue;
			}
			if (key === "plugins") {
				const plugins = { ...base.plugins };
				for (const id of Object.keys(plugins) as (keyof PluginMap)[]) {
					if (typeof v[id] === "boolean") plugins[id] = v[id];
					else if (id in v) invalid(`plugins.${id}`);
				}
				next.plugins = plugins;
			} else {
				const keys = { ...base.keys };
				for (const id of Object.keys(keys)) {
					if (typeof v[id] === "string") keys[id] = v[id];
					else if (id in v) invalid(`keys.${id}`);
				}
				// Validate after merging so exchanging two bindings is supported.
				const bad = Object.keys(keys).find((id) =>
					shortcutError(keys, id, keys[id]),
				);
				if (bad) invalid(`keys.${bad}`);
				else next.keys = keys;
			}
			continue;
		}
		if (key === "customThemes") {
			if (!Array.isArray(v)) {
				invalid(key);
				continue;
			}
			const custom = new Map<string, ThemeDef>();
			for (const t of v) {
				try {
					if (!isRecord(t) || typeof t.id !== "string" || !t.id.trim())
						throw Error();
					const parsed = parseThemeExtension(JSON.stringify(t));
					if (custom.has(parsed.id)) invalid(key);
					custom.set(parsed.id, parsed);
				} catch {
					invalid(key);
				}
			}
			next.customThemes = [...custom.values()];
			continue;
		}
		const range = ranges[key];
		if (
			typeof v !== typeof defaults[key] ||
			(typeof v === "number" &&
				(!Number.isFinite(v) || (range && (v < range[0] || v > range[1])))) ||
			(typeof v === "string" &&
				choices[key] &&
				!choices[key]?.includes(v) &&
				!(key === "syntax" && v === "Strata")) ||
			(key === "accent" && !/^#[0-9a-f]{6}$/i.test(String(v)))
		) {
			invalid(key);
			continue;
		}
		Object.assign(next, { [key]: v });
	}
	if (themeFor(next.theme, next.customThemes).id !== next.theme) {
		invalid("theme");
		next.theme = defaults.theme;
	}
	// Older backups used the menu blur radius as the desktop on/off switch.
	if (!("desktopBlur" in src) && "blur" in src && (!strict || "bgMode" in src))
		next.desktopBlur = next.blur > 0;
	return next;
}

export function importPrefs(raw: string, current: Prefs) {
	const parsed: unknown = JSON.parse(raw);
	if (
		!isRecord(parsed) ||
		!Object.keys(parsed).some((key) => Object.hasOwn(defaults, key))
	)
		throw Error("Paste an exported settings object. No changes applied.");
	const next = readPrefs(parsed, current, true);
	if ("animPreset" in parsed && !("motion" in parsed))
		next.motion = next.animPreset !== "off";
	if (typeof parsed.numbers === "boolean" && !("lineNumberMode" in parsed))
		next.lineNumberMode = parsed.numbers ? "on" : "off";
	if (!("bgMode" in parsed))
		Object.assign(next, transparency(next, next.surfaceOpacity));
	return migratePrefs(next, current.launch);
}

export function migratePrefs(
	raw: Record<string, unknown> | null | undefined,
	platformLaunch: string,
): Prefs {
	const src = isRecord(raw) ? raw : {};
	const merged = readPrefs(src, { ...defaults, launch: platformLaunch }, false);
	// The built-in palette was named after the app's previous name
	if (merged.syntax === "Strata") merged.syntax = defaults.syntax;
	if (!merged.motion) merged.animPreset = "off";
	merged.motion = merged.animPreset !== "off";
	// Preserve explicit Solid selections. Older versions only stored an opacity.
	if (src.bgMode === "none") merged.surfaceOpacity = 100;
	Object.assign(merged, transparency(merged, merged.surfaceOpacity));
	// One build turned this wallpaper on by itself in place of the desktop
	if (
		!src.seeThrough &&
		merged.bgMode === "preset" &&
		merged.bgPreset === "aurora" &&
		merged.surfaceOpacity < 100
	)
		merged.bgMode = "desktop";
	merged.seeThrough = true;
	if (typeof src.numbers === "boolean" && !src.lineNumberMode) {
		merged.lineNumberMode = src.numbers ? "on" : "off";
	}
	merged.numbers = merged.lineNumberMode !== "off";
	return merged;
}

// Profiles are snapshots of personal editor choices, independent of open documents,
// the default folder, live splits, and machine-specific integration settings.
export function editorProfile(p: Prefs): Partial<Prefs> {
	const {launch, launcherPath, redirectOutput, plugins, split, customThemes, ...settings} = p;
	return structuredClone({...settings, customThemes: customThemes.filter(t => t.id === p.theme)});
}

export function applyProfile(p: Prefs, stored: Partial<Prefs>): Partial<Prefs> {
	const next = importPrefs(JSON.stringify(stored),p);
	const profile = editorProfile(next);
	const themes = new Map(p.customThemes.map(t=>[t.id,t]));
	for(const t of profile.customThemes ?? []) themes.set(t.id,t);
	return {...profile,customThemes:[...themes.values()]};
}

export type Doc = {
	id: string;
	text: string;
	saved: string;
	version: number;
	dirty: boolean;
	origin?: string;
};

export type Issue = {
	line: number;
	col: number;
	message: string;
	error: boolean;
};

export const base = (id: string) => id.split(/[\\/]/).at(-1) || id;
export function parent(id: string) {
	const pos = Math.max(id.lastIndexOf("/"), id.lastIndexOf("\\"));
	if (pos < 0) return "";
	return id.slice(0, pos === 0 || (pos === 2 && id[1] === ":") ? pos + 1 : pos);
}
export const join = (dir: string, name: string) =>
	dir + (/[\\/]$/.test(dir) ? "" : dir.includes("\\") ? "\\" : "/") + name;
export const valid = (name: string) =>
	!!name.trim() &&
	!/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(name) &&
	![".", ".."].includes(name);

export function combo(
	e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
) {
	if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return "";
	if (e.key === "+" && (e.ctrlKey || e.metaKey) && !e.altKey) return "Ctrl+=";
	return [
		e.ctrlKey || e.metaKey ? "Ctrl" : "",
		e.altKey ? "Alt" : "",
		e.shiftKey ? "Shift" : "",
		e.key.length === 1 ? e.key.toUpperCase() : e.key,
	]
		.filter(Boolean)
		.join("+");
}

export function warnings(text: string): Issue[] {
	const out: Issue[] = [];
	text.split("\n").some((row, i) => {
		const m = row.match(/^\s*(?:local\s+\w+\s*=\s*)?(wait|spawn|delay)\s*\(/);
		if (m)
			out.push({
				line: i + 1,
				col: row.indexOf(m[1]) + 1,
				message: `Prefer task.${m[1]}() over the legacy ${m[1]}() scheduler.`,
				error: false,
			});
		return out.length >= 100;
	});
	return out;
}

export function load<T>(key: string, fallback: T): T {
	try {
		return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
	} catch {
		return fallback;
	}
}

export const demo = "Starter";
export const examples: Record<string, string> = {
	"Starter/Client/Camera.luau": `-- Camera field-of-view controller
local camera = workspace.CurrentCamera

local function setZoom(fov: number)
    camera.FieldOfView = math.clamp(fov, 40, 100)
end

return setZoom`,
	"Starter/Client/Movement.luau": `-- Client movement speed handler
local Players = game:GetService("Players")
local player = Players.LocalPlayer

local function onSpawn(character: Model)
    local humanoid = character:WaitForChild("Humanoid")
    humanoid.WalkSpeed = 20
end

player.CharacterAdded:Connect(onSpawn)`,
	"Starter/Server/PlayerManager.luau": `--!strict
-- Player lifecycle and session tracking
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local sessions: { [number]: number } = {}

local function onPlayerAdded(player: Player)
    if sessions[player.UserId] then
        return
    end

    -- Track join timestamp for session metrics
    sessions[player.UserId] = os.time()
    print("Welcome to " .. Config.GameName .. ", " .. player.Name)
end

local function onPlayerRemoving(player: Player)
    local joinedAt = sessions[player.UserId]
    if joinedAt then
        local elapsed = os.time() - joinedAt
        print(player.Name, "played for", elapsed, "seconds")
        sessions[player.UserId] = nil
    end
end

-- Connect player events
Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)

for _, player in Players:GetPlayers() do
    task.spawn(onPlayerAdded, player)
end
`,
	"Starter/Server/Leaderboard.luau": `-- Leaderstats setup on player join
local Players = game:GetService("Players")

Players.PlayerAdded:Connect(function(player)
    local stats = Instance.new("Folder")
    stats.Name = "leaderstats"

    local coins = Instance.new("IntValue")
    coins.Name = "Coins"
    coins.Parent = stats
    stats.Parent = player
end)`,
	"Starter/Shared/Config.luau": `-- Shared experience configuration
return table.freeze({
    GameName = "Skyline",
    MaxPlayers = 24,
    SpawnDelay = 3,
})`,
	"Starter/Shared/Utils.lua": `-- Numeric & table helpers
local Utils = {}

function Utils.round(value)
    return math.floor(value + 0.5)
end

return Utils`,
	"Starter/Main.luau": `-- Entry script
print("Hello from Relapse!")`,
};

export const initial = [
	Object.keys(examples)[2],
	Object.keys(examples)[4],
	Object.keys(examples)[1],
];

/** Clear panels need something behind them, so going below 100% shows the
 *  desktop when no background is set. */
export function transparency(
	p: Pick<Prefs, "bgMode" | "bgImage">,
	surfaceOpacity: number,
): Partial<Prefs> {
	if (surfaceOpacity === 100 && p.bgMode === "desktop")
		return { surfaceOpacity, bgMode: "none" };
	if (
		surfaceOpacity < 100 &&
		(p.bgMode === "none" || (p.bgMode === "image" && p.bgImage?.trim() === ""))
	)
		return { surfaceOpacity, bgMode: "desktop" };
	return { surfaceOpacity };
}

export type GlassMode = "solid" | "transparent" | "frosted";

/** Window material is shared by every palette. Wallpaper blur is local;
 * desktop blur is a compositor switch, independent of the menu radius. */
export function glassState(p: Prefs) {
	const wallpaper =
		p.bgMode === "preset" ||
		p.bgMode === "holiday" ||
		(p.bgMode === "image" && !!p.bgImage.trim());
	const desktop = p.bgMode === "desktop" && p.surfaceOpacity < 100;
	const visible = desktop || (wallpaper && p.surfaceOpacity < 100);
	const blur = !p.perfMode && (wallpaper ? p.bgBlur > 0 : p.desktopBlur);
	const mode: GlassMode = !visible ? "solid" : blur ? "frosted" : "transparent";
	return { mode, wallpaper, desktop, nativeFrost: desktop && blur };
}

export function glassModePatch(p: Prefs, mode: GlassMode): Partial<Prefs> {
	if (mode === "solid") return transparency(p, 100);
	const surfaceOpacity = p.surfaceOpacity < 100 ? p.surfaceOpacity : 76;
	if (glassState(p).wallpaper)
		return {
			surfaceOpacity,
			bgBlur: mode === "frosted" ? p.bgBlur || defaults.blur : 0,
		};
	return { bgMode: "desktop", surfaceOpacity, desktopBlur: mode === "frosted" };
}
