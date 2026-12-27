import type { ThemeDef } from "./themes";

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
	theme: "Falcon",
	accent: "#d93b60",
	surfaceOpacity: 100,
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
	restore: true,
	sidebar: true,
	output: true,
	split: false,
	width: 222,
	height: 146,
	limit: 10,
	autoSave: "off",
	trimWhitespace: false,
	finalNewline: false,
	middleClickClose: true,
	doubleClickNewTab: true,

	// Behavior & Roblox
	start: "Editor",
	splash: false,
	confirm: true,
	confirmClose: true,
	notify: true,
	launch: "Desktop",
	robloxUser: "piercedmyheart4z",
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

export function migratePrefs(
	raw: Record<string, unknown> | null | undefined,
	platformLaunch: string,
): Prefs {
	const src = raw && typeof raw === "object" ? raw : {};
	const merged: Prefs = {
		...defaults,
		launch: platformLaunch,
		...(src as Partial<Prefs>),
		keys: {
			...shortcuts,
			...((src.keys && typeof src.keys === "object"
				? src.keys
				: {}) as Record<string, string>),
		},
		plugins: {
			...defaults.plugins,
			...((src.plugins && typeof src.plugins === "object"
				? src.plugins
				: {}) as Partial<PluginMap>),
		},
		customThemes: Array.isArray(src.customThemes)
			? (src.customThemes as ThemeDef[])
			: [],
	};
	// The built-in palette was named after the app's previous name
	if (merged.syntax === "Strata") merged.syntax = defaults.syntax;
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
	// Keep numeric fields in valid bounds
	if (!Number.isFinite(merged.size) || merged.size < 9 || merged.size > 28)
		merged.size = defaults.size;
	if (
		!Number.isFinite(merged.lineHeight) ||
		merged.lineHeight < 12 ||
		merged.lineHeight > 40
	)
		merged.lineHeight = defaults.lineHeight;
	return merged;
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
export const parent = (id: string) =>
	id.slice(0, Math.max(id.lastIndexOf("/"), id.lastIndexOf("\\")));
export const join = (dir: string, name: string) =>
	dir + (dir.includes("\\") ? "\\" : "/") + name;
export const valid = (name: string) =>
	!!name.trim() &&
	!/[<>:"/\\|?*\x00-\x1f]|[. ]$/.test(name) &&
	![".", ".."].includes(name);

export function combo(
	e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">,
) {
	if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) return "";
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
	p: Pick<Prefs, "bgMode">,
	surfaceOpacity: number,
): Partial<Prefs> {
	return surfaceOpacity < 100 && p.bgMode === "none"
		? { surfaceOpacity, bgMode: "desktop" }
		: { surfaceOpacity };
}
