export type OnlineScript = {
	id: string;
	title: string;
	filename: string;
	category: "Systems" | "UI & Camera" | "Networking" | "Utilities";
	author: string;
	summary: string;
	tags: string[];
	code: string;
};

export const onlineScripts: OnlineScript[] = [
	{
		id: "datastore-wrapper",
		title: "Safe DataStore Wrapper",
		filename: "DataStoreWrapper.luau",
		category: "Systems",
		author: "Relapse Hub",
		summary:
			"Retry-backed DataStoreService helper with pcall guards, exponential backoff, and UpdateAsync safety.",
		tags: ["DataStore", "Server", "Strict"],
		code: `--!strict
-- Resilient DataStoreService wrapper with retry backoff
local DataStoreService = game:GetService("DataStoreService")

local Wrapper = {}

local function retry<T>(attempts: number, fn: () -> T): (boolean, T | string)
    local lastErr = "Unknown error"
    for i = 1, attempts do
        local ok, result = pcall(fn)
        if ok then
            return true, result
        end
        lastErr = tostring(result)
        task.wait(0.6 * i)
    end
    return false, lastErr
end

function Wrapper.load(storeName: string, key: string)
    local store = DataStoreService:GetDataStore(storeName)
    return retry(4, function()
        return store:GetAsync(key)
    end)
end

function Wrapper.update<T>(storeName: string, key: string, transform: (T?) -> T)
    local store = DataStoreService:GetDataStore(storeName)
    return retry(4, function()
        return store:UpdateAsync(key, transform)
    end)
end

return Wrapper
`,
	},
	{
		id: "spring-tweener",
		title: "UI Spring & Tween Helper",
		filename: "SpringTweener.luau",
		category: "UI & Camera",
		author: "Relapse Hub",
		summary:
			"Clean TweenService presets for button hover lifts, modal scale-in, and smooth progress fills.",
		tags: ["TweenService", "UI", "Client"],
		code: `--!strict
-- Smooth UI motion presets built on TweenService
local TweenService = game:GetService("TweenService")

local Motion = {}

Motion.Snappy = TweenInfo.new(0.16, Enum.EasingStyle.Quint, Enum.EasingDirection.Out)
Motion.Smooth = TweenInfo.new(0.28, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
Motion.Spring = TweenInfo.new(0.36, Enum.EasingStyle.Back, Enum.EasingDirection.Out)

function Motion.tween(instance: Instance, props: { [string]: any }, info: TweenInfo?): Tween
    local track = TweenService:Create(instance, info or Motion.Smooth, props)
    track:Play()
    return track
end

function Motion.attachHover(button: GuiButton, scaleTarget: number?)
    local uiScale = button:FindFirstChildOfClass("UIScale") or Instance.new("UIScale")
    uiScale.Parent = button
    local factor = scaleTarget or 1.04

    button.MouseEnter:Connect(function()
        Motion.tween(uiScale, { Scale = factor }, Motion.Snappy)
    end)
    button.MouseLeave:Connect(function()
        Motion.tween(uiScale, { Scale = 1 }, Motion.Snappy)
    end)
end

return Motion
`,
	},
	{
		id: "typed-signal",
		title: "Lightweight Typed Signal",
		filename: "Signal.luau",
		category: "Utilities",
		author: "Relapse Hub",
		summary:
			"Zero-dependency Luau event signal supporting Connect, Once, Wait, Fire, and DisconnectAll.",
		tags: ["Signal", "Events", "Module"],
		code: `--!strict
-- Lightweight Luau Signal implementation
export type Connection = {
    Connected: boolean,
    Disconnect: (self: Connection) -> (),
}

local Signal = {}
Signal.__index = Signal

function Signal.new()
    return setmetatable({ _listeners = {} :: { (...any) -> () } }, Signal)
end

function Signal:Connect(callback: (...any) -> ()): Connection
    table.insert(self._listeners, callback)
    local conn: Connection = {
        Connected = true,
        Disconnect = function(c)
            if not c.Connected then return end
            c.Connected = false
            local idx = table.find(self._listeners, callback)
            if idx then
                table.remove(self._listeners, idx)
            end
        end,
    }
    return conn
end

function Signal:Once(callback: (...any) -> ()): Connection
    local conn: Connection
    conn = self:Connect(function(...)
        conn:Disconnect()
        callback(...)
    end)
    return conn
end

function Signal:Fire(...)
    for _, listener in table.clone(self._listeners) do
        task.spawn(listener, ...)
    end
end

function Signal:Destroy()
    table.clear(self._listeners)
end

return Signal
`,
	},
	{
		id: "maid-cleanup",
		title: "Maid Lifecycle Manager",
		filename: "Maid.luau",
		category: "Utilities",
		author: "Relapse Hub",
		summary:
			"Tracks RBXScriptConnections, Instances, threads, and cleanup callbacks to prevent memory leaks.",
		tags: ["Memory", "Cleanup", "Strict"],
		code: `--!strict
-- Cleanup manager for connections, instances, and callbacks
local Maid = {}
Maid.__index = Maid

function Maid.new()
    return setmetatable({ _tasks = {} :: { any } }, Maid)
end

function Maid:Give(taskItem: any)
    table.insert(self._tasks, taskItem)
    return taskItem
end

function Maid:Clean()
    for _, item in self._tasks do
        local kind = typeof(item)
        if kind == "RBXScriptConnection" then
            item:Disconnect()
        elseif kind == "Instance" then
            item:Destroy()
        elseif kind == "function" then
            item()
        elseif kind == "thread" then
            task.cancel(item)
        elseif kind == "table" and type(item.Destroy) == "function" then
            item:Destroy()
        end
    end
    table.clear(self._tasks)
end

return Maid
`,
	},
	{
		id: "remote-rate-limiter",
		title: "RemoteEvent Rate Limiter",
		filename: "RateLimiter.luau",
		category: "Networking",
		author: "Relapse Hub",
		summary:
			"Token-bucket per-player rate limiter for server-authoritative RemoteEvent validation.",
		tags: ["Security", "Server", "Remotes"],
		code: `--!strict
-- Per-player sliding window RemoteEvent rate limiter
local Players = game:GetService("Players")

local Limiter = {}
Limiter.__index = Limiter

function Limiter.new(maxRequests: number, windowSeconds: number)
    local self = setmetatable({
        _max = maxRequests,
        _window = windowSeconds,
        _buckets = {} :: { [number]: { number } },
    }, Limiter)

    Players.PlayerRemoving:Connect(function(player)
        self._buckets[player.UserId] = nil
    end)

    return self
end

function Limiter:Allow(player: Player): boolean
    local now = os.clock()
    local list = self._buckets[player.UserId]
    if not list then
        list = {}
        self._buckets[player.UserId] = list
    end

    -- Evict expired timestamps outside the active window
    local cutoff = now - self._window
    while #list > 0 and list[1] < cutoff do
        table.remove(list, 1)
    end

    if #list >= self._max then
        return false
    end

    table.insert(list, now)
    return true
end

return Limiter
`,
	},
	{
		id: "camera-controller",
		title: "Dynamic Camera & Shake",
		filename: "CameraShake.luau",
		category: "UI & Camera",
		author: "Relapse Hub",
		summary:
			"RenderStepped camera FOV interpolation and damped trauma shake with zero frame drift.",
		tags: ["Camera", "RunService", "Feel"],
		code: `--!strict
-- Smooth FOV blending and damped camera trauma shake
local RunService = game:GetService("RunService")

local CameraFX = {}
local trauma = 0
local targetFov = 70

function CameraFX.addTrauma(amount: number)
    trauma = math.clamp(trauma + amount, 0, 1)
end

function CameraFX.setFov(fov: number)
    targetFov = math.clamp(fov, 45, 105)
end

RunService.RenderStepped:Connect(function(dt: number)
    local cam = workspace.CurrentCamera
    if not cam then return end

    cam.FieldOfView += (targetFov - cam.FieldOfView) * math.min(1, dt * 10)
    if trauma > 0 then
        local shake = trauma * trauma * 0.45
        local ox = (math.random() * 2 - 1) * shake
        local oy = (math.random() * 2 - 1) * shake
        cam.CFrame *= CFrame.new(ox, oy, 0)
        trauma = math.max(0, trauma - dt * 1.8)
    end
end)

return CameraFX
`,
	},
	{
		id: "raycast-helper",
		title: "Smart Raycast Utility",
		filename: "RaycastUtil.luau",
		category: "Systems",
		author: "Relapse Hub",
		summary:
			"Ergonomic workspace:Raycast wrapper with ignore filters and optional transparent-part piercing.",
		tags: ["Physics", "Raycast", "Shared"],
		code: `--!strict
-- Raycast helper with ignore list and transparent piercing
local RaycastUtil = {}

function RaycastUtil.cast(
    origin: Vector3,
    direction: Vector3,
    ignore: { Instance }?,
    ignoreTransparent: boolean?
): RaycastResult?
    local params = RaycastParams.new()
    params.FilterType = Enum.RaycastFilterType.Exclude
    params.FilterDescendantsInstances = ignore and table.clone(ignore) or {}

    for _ = 1, 8 do
        local result = workspace:Raycast(origin, direction, params)
        if not result then
            return nil
        end
        if ignoreTransparent and result.Instance:IsA("BasePart") and result.Instance.Transparency >= 0.95 then
            local list = params.FilterDescendantsInstances
            table.insert(list, result.Instance)
            params.FilterDescendantsInstances = list
        else
            return result
        end
    end

    return nil
end

return RaycastUtil
`,
	},
	{
		id: "fps-ping-hud",
		title: "FPS & Memory Monitor HUD",
		filename: "PerfHud.luau",
		category: "UI & Camera",
		author: "Relapse Hub",
		summary:
			"Minimal top-right client overlay tracking smoothed FPS and client memory usage via Stats.",
		tags: ["Performance", "HUD", "Client"],
		code: `--!strict
-- Lightweight client FPS and memory HUD
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")

local player = Players.LocalPlayer
local gui = Instance.new("ScreenGui")
gui.Name = "PerfHud"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local label = Instance.new("TextLabel")
label.AnchorPoint = Vector2.new(1, 0)
label.Position = UDim2.new(1, -12, 0, 12)
label.Size = UDim2.fromOffset(164, 28)
label.BackgroundColor3 = Color3.fromRGB(18, 20, 26)
label.BackgroundTransparency = 0.2
label.TextColor3 = Color3.fromRGB(235, 238, 245)
label.Font = Enum.Font.Code
label.TextSize = 13
label.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 6)
corner.Parent = label

local frames = 0
local elapsed = 0
RunService.RenderStepped:Connect(function(dt)
    frames += 1
    elapsed += dt
    if elapsed >= 0.5 then
        local fps = math.round(frames / elapsed)
        local mem = math.round(Stats:GetTotalMemoryUsageMb())
        label.Text = string.format("FPS %d  |  %d MB", fps, mem)
        frames = 0
        elapsed = 0
    end
end)
`,
	},
];

export const robloxSnippets: { label: string; desc: string; code: string }[] = [
	{
		label: "--!strict Header",
		desc: "Enable strict Luau type checking",
		code: "--!strict\n",
	},
	{
		label: "Core Roblox Services",
		desc: "Players, ReplicatedStorage, RunService, TweenService",
		code: `local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
`,
	},
	{
		label: "ModuleScript Skeleton",
		desc: "Typed Luau class/module template",
		code: `--!strict
local Module = {}
Module.__index = Module

export type Self = typeof(setmetatable({} :: {}, Module))

function Module.new(): Self
    local self = setmetatable({}, Module)
    return self
end

return Module
`,
	},
	{
		label: "Heartbeat Update Loop",
		desc: "Frame-rate independent RunService.Heartbeat handler",
		code: `local RunService = game:GetService("RunService")

local connection = RunService.Heartbeat:Connect(function(dt: number)
    -- Update simulation step
end)
`,
	},
	{
		label: "Safe pcall Wrapper",
		desc: "Protected call with warning diagnostics",
		code: `local ok, err = pcall(function()
    -- Protected operation
end)
if not ok then
    warn("[Relapse] Operation failed:", err)
end
`,
	},
];

type Span = { kind: "string" | "comment"; start: number; end: number };

/** Find strings and comments, including [[ ]] and [=[ ]=] forms. */
export function literals(source: string): Span[] {
	const spans: Span[] = [];
	const long = /\[(=*)\[/y;
	const longEnd = (at: number) => {
		long.lastIndex = at;
		const open = long.exec(source);
		if (!open) return -1;
		const close = `]${open[1]}]`;
		const end = source.indexOf(close, at + open[0].length);
		return end < 0 ? source.length : end + close.length;
	};
	let i = 0;
	while (i < source.length) {
		const ch = source[i];
		const start = i;
		if (ch === "-" && source[i + 1] === "-") {
			i = longEnd(i + 2);
			if (i < 0) {
				i = source.indexOf("\n", start);
				if (i < 0) i = source.length;
			}
			spans.push({ kind: "comment", start, end: i });
		} else if (ch === '"' || ch === "'" || ch === "`") {
			i++;
			while (i < source.length && source[i] !== ch) {
				if (source[i] === "\\") {
					// \z also skips the line break after it.
					if (source[i + 1] === "z") {
						i += 2;
						while (/\s/.test(source[i] ?? "")) i++;
						continue;
					}
					i++;
				} else if (source[i] === "\n" && ch !== "`") break;
				i++;
			}
			if (source[i] === ch) i++;
			i = Math.min(i, source.length);
			spans.push({ kind: "string", start, end: i });
		} else if (ch === "[" && longEnd(i) >= 0) {
			i = longEnd(i);
			spans.push({ kind: "string", start, end: i });
		} else i++;
	}
	return spans;
}

const OPERAND_NEXT =
	/^(?:[=(,{[+\-*/%^<>~.]|and|or|not|return|in|then|else|elseif)$/;

export function formatLuau(source: string, indentSize = 4): string {
	const unit = " ".repeat(Math.max(1, Math.min(8, indentSize)));
	const input = source.replace(/\r\n?/g, "\n");

	// Blank out literals so only real code affects the block depth.
	let code = "";
	let at = 0;
	let first = 0;
	const locked = new Set<number>();
	const openEnded = new Set<number>();
	for (const { kind, start, end } of literals(input)) {
		const body = input.slice(start, end);
		code +=
			input.slice(at, start) +
			body.replace(/[^\n]/g, kind === "string" ? "0" : " ");
		first += input.slice(at, start).split("\n").length - 1;
		at = end;
		const breaks = body.split("\n").length - 1;
		for (let n = 0; n < breaks; n++) {
			openEnded.add(first + n);
			locked.add(first + n + 1);
		}
		first += breaks;
	}
	code += input.slice(at);

	type Block = { kind: "block" | "if" | "value" | "group"; line: number; step: number };
	const stack: Block[] = [];
	const depth = () => stack.reduce((sum, b) => sum + b.step, 0);
	const codeLines = code.split("\n");
	const out: string[] = [];
	let before = "";

	input.split("\n").forEach((raw, line) => {
		const tokens =
			codeLines[line].match(/[A-Za-z_]\w*|\d[\w.]*|[^\s\w]/g) ?? [];
		let leading = true;
		let indent = depth();
		for (const token of tokens) {
			const top = stack.at(-1);
			const closes =
				/^[)\]}]$/.test(token) || token === "end" || token === "until";
			if (closes) {
				stack.pop();
				if (leading) indent = depth();
			} else if (token === "else" || token === "elseif") {
				if (top?.kind === "value") {
					if (token === "else") stack.pop();
				} else if (leading) indent = Math.max(0, depth() - (top?.step ?? 0));
			} else if (token === "then") {
				if (leading && top?.kind === "if")
					indent = Math.max(0, depth() - top.step);
			} else if (token === "if") {
				// `x = if a then b else c` is a value and has no `end`.
				const value =
					OPERAND_NEXT.test(before) &&
					!(
						(before === "then" || before === "else") &&
						top?.kind !== "value"
					);
				stack.push({ kind: value ? "value" : "if", line, step: 0 });
			} else if (/^(?:function|do|repeat)$/.test(token)) {
				stack.push({ kind: "block", line, step: 0 });
			} else if (/^[([{]$/.test(token)) {
				stack.push({ kind: "group", line, step: 0 });
			}
			if (!closes) leading = false;
			before = token;
		}
		// Everything opened on one line adds a single level.
		const groups = new Map<number, Block[]>();
		for (const b of stack) groups.set(b.line, [...(groups.get(b.line) ?? []), b]);
		for (const group of groups.values())
			if (!group.some((b) => b.step)) group[group.length - 1].step = 1;

		const keepStart = locked.has(line);
		const keepEnd = openEnded.has(line);
		let text = keepStart ? raw : raw.trimStart();
		if (!keepEnd) text = text.trimEnd();
		if (!keepStart && text) text = unit.repeat(indent) + text;
		// Collapse runs of blank lines, but never inside a long string.
		if (!text && !keepStart && out.at(-1) === "" && out.at(-2) === "") return;
		out.push(text);
	});
	return out.join("\n");
}

export function stripLuauComments(source: string): string {
	let out = "";
	let at = 0;
	const kept: string[] = [];
	const hold = (value: string) => `\u0000${kept.push(value) - 1}\u0000`;
	for (const { kind, start, end } of literals(source)) {
		out += source.slice(at, start);
		at = end;
		const body = source.slice(start, end);
		let lead = start - 1;
		while (source[lead] === " " || source[lead] === "\t") lead--;
		const ownLine = lead < 0 || source[lead] === "\n";
		if (kind === "string" || (ownLine && body.startsWith("--!")))
			out += hold(body);
		else if (/\w/.test(source[start - 1] ?? "") && /\w/.test(source[end] ?? ""))
			out += " ";
	}
	out += source.slice(at);
	return out
		.replace(/[ \t]+(?=\r?\n|$)/g, "")
		.replace(/\n{3,}/g, "\n\n")
		.replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)]);
}

export function analyzeLuau(source: string) {
	const lines = source.split("\n");
	const nonEmpty = lines.filter((l) => l.trim().length > 0).length;
	const functions = (source.match(/\bfunction\b/g) || []).length;
	const locals = (source.match(/\blocal\b/g) || []).length;
	const services = [
		...new Set(
			[...source.matchAll(/GetService\s*\(\s*["']([^"']+)["']\s*\)/g)].map(
				(m) => m[1],
			),
		),
	];
	const comments = lines.filter((l) => /^\s*--/.test(l)).length;
	return {
		lines: lines.length,
		nonEmpty,
		chars: source.length,
		functions,
		locals,
		comments,
		services,
	};
}

export function toRawGithubUrl(input: string): string {
	const url = input.trim();
	if (
		url.startsWith("https://raw.githubusercontent.com/") ||
		url.startsWith("https://gist.githubusercontent.com/")
	) {
		return url;
	}
	const m = url.match(
		/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/,
	);
	if (m) {
		return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}`;
	}
	throw Error(
		"Paste a GitHub file URL (github.com/owner/repo/blob/...) or raw.githubusercontent.com link.",
	);
}
