import { getCurrentWindow } from "@tauri-apps/api/window";
import {
	ArrowRight,
	ChevronRight,
	Clock3,
	CodeXml,
	Columns2,
	Copy,
	CopyPlus,
	Ellipsis,
	FilePlus2,
	FolderOpen,
	Globe,
	House,
	LockKeyhole,
	Minus,
	Monitor,
	Palette,
	PanelBottom,
	PanelLeft,
	Pencil,
	Play,
	Plus,
	RefreshCw,
	Save,
	Search,
	Settings2,
	Square,
	Trash2,
	TriangleAlert,
	Wand2,
	Wrench,
	X,
	Zap,
} from "lucide-react";
import type { editor } from "monaco-editor";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createRoot } from "react-dom/client";
import { Backdrop } from "./Backdrop";
import { Clients } from "./Clients";
import { Console, type Log } from "./Console";
import {
	dispose,
	Editor,
	insertEditorText,
	markers,
	model,
	moveModel,
	replaceModelText,
} from "./Editor";
import { Explorer, Lua } from "./Explorer";
import * as io from "./io";
import { Mark } from "./Mark";
import { detectScrollbars, Glider, guardSelection, useStable } from "./Motion";
import { Online } from "./Online";
import { type Modal, Overlay } from "./Overlay";
import {
	analyzeLuau,
	formatLuau,
	robloxSnippets,
	stripLuauComments,
	toRawGithubUrl,
} from "./plugins";
import { labels, Settings } from "./Settings";
import {
	base,
	combo,
	type Doc,
	defaults,
	demo,
	type Issue,
	initial,
	join,
	load,
	migratePrefs,
	type Prefs,
	parent,
	transparency,
	valid,
} from "./state";
import "./style.css";
import "./motion.css";
import { ThemeButton } from "./ThemePicker";
import { seasonalThemeId, surface, themeFor, themeSections } from "./themes";

const version = "v1.0.0";
const win = io.native ? getCurrentWindow() : null;
const platformLaunch = "Desktop";
const rawSaved = load<Record<string, unknown> | null>("prefs", null);
const migrated = migratePrefs(rawSaved, platformLaunch);
if (migrated.autoHoliday) {
	const seasonal = seasonalThemeId();
	migrated.theme = seasonal;
	migrated.accent = themeFor(seasonal, migrated.customThemes).accent;
	migrated.holidayFx = true;
}

const start: Prefs = migrated.restore
	? migrated
	: {
			...migrated,
			sidebar: true,
			output: true,
			split: false,
			width: defaults.width,
			height: defaults.height,
		};

const rootPath = load("root", demo);
const restored = start.restore
	? load<string[]>("tabs", initial)
	: rootPath === demo
		? initial
		: [];
const last = start.restore ? load("active", restored[0]) : restored[0];
const unavailable =
	"Open the Relapse desktop app to execute scripts on connected clients.";
const now = () => new Date().toLocaleTimeString("en-GB");

function App() {
	const [p, prefs] = useState<Prefs>(start),
		[page, show] = useState(start.start),
		[onlineTab, setOnlineTab] = useState<"library" | "github" | "snippets">(
			"library",
		),
		[busy, loading] = useState(true),
		[splash, display] = useState(start.splash);

	const [root, folder] = useState(rootPath),
		[items, index] = useState(new Map<string, boolean>()),
		[expanded, expand] = useState(
			load<string[]>("expanded", [
				"Starter/Client",
				"Starter/Server",
				"Starter/Shared",
			]),
		);

	const [tabs, setTabs] = useState<Doc[]>([]),
		[active, activate] = useState(""),
		[recent, history] = useState(load<string[]>("recent", [])),
		[favorites, pin] = useState(load<string[]>("stars", [initial[1]]));

	const [other, companion] = useState(start.split ? load("other", "") : "");
	const [right, onRight] = useState(
		start.split && load<boolean>("right", false),
	);
	const [auto, queue] = useState(load<string[]>("auto", []));
	const [menu, context] = useState<{ d: Doc; x: number; y: number } | null>(
		null,
	);
	const [quickPop, setQuickPop] = useState(false);
	const [gitBranch, setGitBranch] = useState("");
	const [relapseClients, setRelapseClients] = useState<io.RelapseClient[]>([]);
	const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
	const executedSessions = useRef<Set<string>>(new Set());
	const autoRef = useRef(auto);
	autoRef.current = auto;

	const leftCursor = useRef<HTMLSpanElement>(null);
	const rightCursor = useRef<HTMLSpanElement>(null);
	const [issues, report] = useState<Issue[]>([]),
		[view, select] = useState("Output"),
		[logs, append] = useState<Log[]>([]),
		[max, maximize] = useState(false);

	const [modal, overlay] = useState<Modal | null>(null),
		[toast, notify] = useState(""),
		timer = useRef(0),
		autoSaveTimer = useRef(0),
		focused = useRef<editor.IStandaloneCodeEditor | null>(null),
		count = useRef(0);

	const [size, resize] = useState([innerWidth, innerHeight]),
		[ratio, divide] = useState(load("ratio", 50));

	const doc = tabs.find((t) => t.id === active);
	const dirty = useRef(false);
	dirty.current = tabs.some((t) => t.dirty);

	const activeTheme = useMemo(
		() => themeFor(p.theme, p.customThemes),
		[p.theme, p.customThemes],
	);

	const seeThrough = p.bgMode === "desktop";
	const hasBackdrop =
		seeThrough ||
		p.bgMode === "preset" ||
		p.bgMode === "holiday" ||
		(p.bgMode === "image" && !!p.bgImage.trim());

	// The window itself is clear, so the page paints its own solid backing
	useEffect(() => {
		document.body.style.background = seeThrough ? "transparent" : activeTheme.bg;
	}, [seeThrough, activeTheme]);

	const frosted = seeThrough && p.blur > 0 && !p.perfMode;
	const frostSent = useRef(false);
	useEffect(() => {
		if (frosted === frostSent.current) return;
		frostSent.current = frosted;
		io.frost(frosted).then(
			(works) => {
				if (frosted && !works)
					log("This desktop has background blur turned off", "Warning");
			},
			(e) => log(String(e), "Warning"),
		);
	});

	const set = useCallback(
		(patch: Partial<Prefs>) => prefs((old) => ({ ...old, ...patch })),
		[],
	);

	const log = useCallback(
		(msg: string, kind = "Info", popup = false, source = "Workspace") => {
			append((old) => [...old.slice(-299), { time: now(), msg, kind, source }]);
			if (popup) {
				prefs((cur) => {
					if (cur.notify || kind === "Error") {
						notify(msg);
						clearTimeout(timer.current);
						timer.current = window.setTimeout(() => notify(""), 4000);
					}
					return cur;
				});
			}
		},
		[],
	);

	const fail = useCallback(
		(e: unknown) => log(String(e).replace(/^Error: /, ""), "Error", true),
		[log],
	);

	const run = useCallback(
		(fn: () => unknown) => Promise.resolve().then(fn).catch(fail),
		[fail],
	);

	const scanToken = useRef(0);
	const refresh = useCallback(
		async (path = root, dirs = expanded) => {
			const token = ++scanToken.current;
			const map = new Map<string, boolean>();
			async function scan(d: string) {
				const found = await io.list(d);
				for (const [id, isFolder] of found) map.set(id, isFolder);
				await Promise.all(
					found
						.filter(([id, dir]) => dir && (dirs.includes(id) || io.local(id)))
						.map(([id]) => scan(id)),
				);
			}
			await scan(path);
			if (token === scanToken.current) index(map);
		},
		[root, expanded],
	);

	const remember = useCallback(
		(id: string) => {
			if (!id.startsWith("untitled:"))
				history((old) =>
					[id, ...old.filter((v) => v !== id)].slice(0, p.limit),
				);
		},
		[p.limit],
	);

	async function get(id: string): Promise<Doc> {
		const text = await io.read(id);
		return { id, text, saved: text, version: 1, dirty: false };
	}

	const toggleAuto = useCallback(
		(id: string) => {
			if (auto.includes(id)) {
				queue(auto.filter((v) => v !== id));
				return;
			}
			if (id.startsWith("untitled:") || !/\.luau?$/i.test(id))
				return fail("Save this script as a .lua or .luau file first.");
			queue([...auto, id]);
			log(
				base(id) + " added to Autoexecute (runs when a Relapse client attaches).",
				"Info",
				true,
			);
		},
		[auto, fail, log],
	);

	function rename(d: Doc) {
		const untitled = d.id.startsWith("untitled:");
		overlay({
			title: untitled
				? "Rename tab"
				: io.local(d.id)
					? "Rename Starter script"
					: "Rename file on disk",
			initial: base(d.id),
			icon: "rename",
			cta: "Rename",
			submit: (name) =>
				run(async () => {
					if (!valid(name))
						throw Error("Use a file name without path separators.");
					const ext = base(d.id).split(".").at(-1) || "luau";
					const full = /\.(lua|luau|txt)$/i.test(name)
						? name
						: name + "." + ext;
					const next = join(parent(d.id), full);
					if (next === d.id) return;
					if (tabs.some((t) => t.id === next))
						throw Error("This script is already open.");
					await io.rename(d.id, next, d.saved);
					moveModel(d.id, next);
					update(d, { id: next });
					const replace = (id: string) => (id === d.id ? next : id);
					const remap = (ids: string[]) => [...new Set(ids.map(replace))];
					activate(replace);
					companion(replace);
					pin(remap);
					history(remap);
					queue((old) => remap(old).filter((v) => /\.luau?$/i.test(v)));
					await refresh();
				}),
		});
	}

	function nextBlank(extension: string, prefix = "Untitled", text = "") {
		let id: string;
		do {
			id = `untitled:/${prefix}-${++count.current}${extension}`;
		} while (tabs.some((t) => t.id === id));
		return { id, text, saved: text, version: 1, dirty: false };
	}

	function openCodeTab(filename: string, code: string, origin: string) {
		const cleanName = filename.replace(/[^a-zA-Z0-9._-]/g, "_") || "script.luau";
		const extMatch = cleanName.match(/\.(luau|lua|txt)$/i);
		const ext = extMatch ? extMatch[0] : ".luau";
		const stem = extMatch ? cleanName.slice(0, -ext.length) : cleanName;
		let id = `untitled:/${stem}${ext}`;
		if (tabs.some((t) => t.id === id)) {
			id = `untitled:/${stem}-${++count.current}${ext}`;
		}
		const newDoc: Doc = {
			id,
			text: code,
			saved: code,
			version: 1,
			dirty: false,
			origin,
		};
		setTabs((old) => [...old, newDoc]);
		activate(id);
		show("Editor");
		log(`Opened ${base(id)} from ${origin}`, "Success", true, origin);
	}

	function splitEditor() {
		const left = doc ?? nextBlank(".luau"),
			sideDoc = nextBlank(".lua");
		setTabs((old) => [...old, ...(doc ? [] : [left]), sideDoc]);
		companion(left.id);
		activate(sideDoc.id);
		onRight(true);
		set({ split: true });
	}

	function merge() {
		if (right && other) activate(other);
		companion("");
		onRight(false);
		set({ split: false });
	}

	useEffect(() => {
		if (busy) return;
		if (!p.split) {
			if (other) companion("");
			if (right) onRight(false);
			return;
		}
		if (
			!other ||
			other === active ||
			!tabs.some((t) => t.id === other) ||
			!active
		)
			splitEditor();
	}, [busy, p.split, active, other]);

	const side = p.split
		? tabs.find((t) => t.id === other && t.id !== active)
		: undefined;

	function focus(id: string) {
		if (side && id === other) {
			companion(active);
			onRight(!right);
		}
		activate(id);
		show("Editor");
		remember(id);
		if (active === id) focused.current?.focus();
	}

	async function open(id: string) {
		if (!tabs.some((t) => t.id === id)) {
			const d = await get(id);
			setTabs((old) => (old.some((t) => t.id === id) ? old : [...old, d]));
			log("Opened " + base(id));
		}
		focus(id);
	}

	function add() {
		const blank = nextBlank(".luau");
		setTabs((old) => [...old, blank]);
		focus(blank.id);
	}

	function duplicateTab(d: Doc) {
		const text = model(d).getValue();
		const name = base(d.id);
		const dot = name.lastIndexOf(".");
		const stem = dot > 0 ? name.slice(0, dot) : name;
		const ext = dot > 0 ? name.slice(dot) : ".luau";
		const copyDoc = nextBlank(ext, stem + "-copy", text);
		setTabs((old) => [...old, copyDoc]);
		focus(copyDoc.id);
	}

	function update(d: Doc, patch: Partial<Doc>) {
		setTabs((old) => old.map((t) => (t.id === d.id ? { ...t, ...patch } : t)));
	}

	const previousTabs = useRef<Doc[]>([]);
	useEffect(() => {
		for (const old of previousTabs.current)
			if (!tabs.some((t) => t.id === old.id)) dispose(old.id);
		previousTabs.current = tabs;
	}, [tabs]);

	useEffect(() => {
		if (!splash && page === "Editor" && !modal) focused.current?.focus();
	}, [splash, page, modal]);

	function changed(d: Doc) {
		const isDirty = model(d).getAlternativeVersionId() !== d.version;
		if (isDirty !== d.dirty) update(d, { dirty: isDirty });
		if (
			isDirty &&
			p.autoSave === "delay" &&
			!d.id.startsWith("untitled:")
		) {
			clearTimeout(autoSaveTimer.current);
			autoSaveTimer.current = window.setTimeout(() => {
				run(() => saveDoc(d, false, true));
			}, 1000);
		}
	}

	async function close(d = doc) {
		if (
			!d ||
			(d.dirty &&
				p.confirmClose &&
				!(await io.confirmAction(
					"Discard unsaved changes to " + base(d.id) + "?",
				)))
		)
			return;
		const rest = tabs.filter((t) => t.id !== d.id);
		setTabs(rest);
		if (side && (d.id === active || d.id === other)) {
			activate(d.id === active ? other : active);
			companion("");
			onRight(false);
			set({ split: false });
		} else if (d.id === active)
			activate(rest[Math.max(0, tabs.indexOf(d) - 1)]?.id || "");
	}

	async function closeOthers(keep: Doc) {
		const others = tabs.filter((t) => t.id !== keep.id);
		if (
			others.some((t) => t.dirty) &&
			p.confirmClose &&
			!(await io.confirmAction(
				"Discard unsaved changes in other open tabs?",
			))
		)
			return;
		setTabs([keep]);
		activate(keep.id);
		companion("");
		onRight(false);
		if (p.split) set({ split: false });
	}

	async function saveDoc(d: Doc, as = false, silent = false) {
		async function commit(path: string) {
			if (path !== d.id && tabs.some((t) => t.id === path))
				throw Error("This file is already open in another tab.");
			const md = model(d);
			let text = md.getValue(undefined, true);
			if (p.trimWhitespace) {
				text = text
					.split("\n")
					.map((l) => l.replace(/[ \t]+$/, ""))
					.join("\n");
			}
			if (p.finalNewline && text.length > 0 && !text.endsWith("\n")) {
				text += "\n";
			}
			if (text !== md.getValue(undefined, true)) {
				replaceModelText(d, text);
			}
			const version = md.getAlternativeVersionId();
			await io.write(path, text, path === d.id ? d.saved : null);
			if (path === d.id)
				update(d, {
					saved: text,
					version,
					dirty: version !== md.getAlternativeVersionId(),
				});
			else {
				const latest = md.getValue(undefined, true);
				moveModel(d.id, path);
				update(d, {
					id: path,
					text: latest,
					saved: text,
					version,
					dirty: latest !== text,
				});
				activate((id) => (id === d.id ? path : id));
				companion((id) => (id === d.id ? path : id));
			}
			remember(path);
			if (!silent) log("Saved " + base(path), "Success", true);
			await refresh();
		}
		if (!as && !d.id.startsWith("untitled:")) return commit(d.id);
		if (!io.native)
			return promptName("Save as in Starter", false, (name) =>
				commit(join(demo, name)),
			);
		const path = await io.choose("save", root, base(d.id));
		if (path) await commit(path);
	}

	async function save(as = false) {
		if (doc) await saveDoc(doc, as, false);
	}

	function promptName(
		title: string,
		dir: boolean,
		fn: (name: string) => unknown,
	) {
		overlay({
			title,
			icon: dir ? "folder" : "file",
			cta: dir ? "Create folder" : "Create script",
			submit: (name) =>
				run(() => {
					if (!valid(name))
						throw Error("Enter a valid name without path separators.");
					return fn(
						dir || /\.(lua|luau|txt)$/i.test(name) ? name : name + ".luau",
					);
				}),
		});
	}

	const createEntry = useCallback(
		(path: string, dir: boolean) => {
			promptName(
				(dir ? "New folder in " : "New script in ") + base(path),
				dir,
				async (name) => {
					const id = join(path, name);
					await io.create(id, dir);
					const dirs = [...new Set([...expanded, path])];
					expand(dirs);
					await refresh(root, dirs);
					if (!dir) await open(id);
				},
			);
		},
		[expanded, root, refresh],
	);

	async function pick(path?: string) {
		const chosen = path || (await io.choose("folder", root));
		if (!chosen) return;
		await refresh(chosen, []);
		folder(chosen);
		expand([]);
		setGitBranch("");
		log("Workspace opened · " + base(chosen), "Success", true);
	}

	async function launch() {
		if (p.launch === "Browser" || !io.native) {
			await io.launch(true);
			log("Opened Roblox Discover in browser.", "Info", true);
			return;
		}
		const cfg = await io.relapseConfigGet(p.launcherPath);
		const pid = await io.relapseLaunch(
			cfg.defaultProfile,
			undefined,
			undefined,
			p.launcherPath,
		);
		log(
			`Launched Relapse profile '${cfg.defaultProfile}' (PID ${pid})`,
			"Success",
			true,
			"Relapse",
		);
	}

	const openRelapseDir = useCallback(
		(kind: "workspace" | "autoexec") => {
			run(async () => {
				const dir = await io.relapseGrantDir(kind);
				await pick(dir);
				show("Editor");
			});
		},
		[run],
	);

	const syncActiveToAutoexec = useCallback(() => {
		if (!doc) return fail("Open a script tab first.");
		run(async () => {
			const name = base(doc.id);
			const savedPath = await io.relapseAutoexecWrite(
				name,
				model(doc).getValue(),
			);
			log(`Saved ${name} to ${savedPath}`, "Success", true, "Autoexec");
		});
	}, [doc, fail, log, run]);

	const toggleTarget = useCallback((socketPath: string) => {
		setSelectedTargets((prev) =>
			prev.includes(socketPath)
				? prev.filter((s) => s !== socketPath)
				: [...prev, socketPath],
		);
	}, []);

	async function copy() {
		if (doc) {
			await io.copy(model(doc).getValue());
			log("Script copied", "Success", true);
		}
	}

	async function clear() {
		if (
			!doc ||
			(p.confirm &&
				!(await io.confirmAction(
					"Clear " + base(active) + "? You can undo this change.",
				)))
		)
			return;
		replaceModelText(doc, "");
	}

	// ── Plugin Actions ────────────────────────────────────────────────────────
	const runGit = useCallback(
		(act: string) => {
			if (act === "commit") {
				overlay({
					title: "Git commit message",
					placeholder: "feat: describe your change…",
					icon: "commit",
					cta: "Commit",
					submit: (msg) =>
						run(async () => {
							const res = await io.gitAction(root, "commit", msg);
							if (res.branch) setGitBranch(res.branch);
							log(res.output, res.ok ? "Success" : "Error", true, "Git");
							set({ output: true });
							select("Output");
						}),
				});
				return;
			}
			run(async () => {
				const res = await io.gitAction(root, act);
				if (res.branch) setGitBranch(res.branch);
				log(
					`Git ${act}: ${res.output}`,
					res.ok ? "Info" : "Warning",
					!res.ok,
					"Git",
				);
				set({ output: true });
				select("Output");
			});
		},
		[root, log, run, set],
	);

	const runTool = useCallback(
		(tool: string) => {
			if (tool === "gh-url") {
				overlay({
					title: "Import script from GitHub URL",
					placeholder: "https://github.com/owner/repo/blob/main/script.luau",
					icon: "url",
					cta: "Import",
					submit: (url) =>
						run(async () => {
							const raw = toRawGithubUrl(url);
							const code = await io.githubRaw(raw);
							const fname = raw.split("/").at(-1) || "github.luau";
							openCodeTab(fname, code, "GitHub");
						}),
				});
				return;
			}
			if (tool === "demo-file") {
				openCodeTab(
					"relapse-showcase-demo.luau",
					`--!strict\n-- Relapse Showcase plugin demo\nlocal Players = game:GetService("Players")\n\nprint("Relapse workspace ready for", #Players:GetPlayers(), "players")\n`,
					"Showcase",
				);
				return;
			}
			if (tool === "module-tpl") {
				openCodeTab("NewModule.luau", robloxSnippets[2].code, "Showcase");
				return;
			}
			if (!doc) return fail("Open a script tab first.");
			if (tool === "format") {
				const formatted = formatLuau(model(doc).getValue(), p.indent);
				replaceModelText(doc, formatted);
				log("Formatted " + base(doc.id), "Success", true, "Tools");
				return;
			}
			if (tool === "strip") {
				const stripped = stripLuauComments(model(doc).getValue());
				replaceModelText(doc, stripped);
				log("Stripped comments in " + base(doc.id), "Info", true, "Tools");
				return;
			}
			if (tool === "stats") {
				const st = analyzeLuau(model(doc).getValue());
				const svcs = st.services.length ? st.services.join(", ") : "none";
				log(
					`${base(doc.id)} · ${st.lines} lines (${st.nonEmpty} code, ${st.comments} comments) · ${st.functions} funcs · ${st.locals} locals · Services: ${svcs}`,
					"Info",
					true,
					"Tools",
				);
				set({ output: true });
				select("Output");
				return;
			}
			if (tool === "strict") {
				const cur = model(doc).getValue();
				if (!cur.startsWith("--!strict")) {
					replaceModelText(doc, "--!strict\n" + cur);
					log("Prepended --!strict directive", "Success", true, "Tools");
				}
				return;
			}
			if (tool === "services") {
				insertEditorText(focused.current, doc, robloxSnippets[1].code);
				log("Inserted core Roblox services", "Info", true, "Tools");
			}
		},
		[doc, p.indent, fail, log, run, set],
	);

	const openOnline = useCallback(
		(tab: "library" | "github" | "snippets" = "library") => {
			setOnlineTab(tab);
			show("Online");
		},
		[],
	);

	const commands: Record<string, () => unknown> = {
		new: add,
		open: async () => {
			const path = await io.choose("open", root);
			if (path) await open(path);
		},
		save: () => save(),
		as: () => save(true),
		close: () => close(),
		split: () => (p.split ? merge() : splitEditor()),
		clients: () => show("Clients"),
		online: () => openOnline("library"),
		format: () => runTool("format"),
		zoomIn: () =>
			set({ size: Math.min(24, Math.round((p.size + 1) * 100) / 100) }),
		zoomOut: () =>
			set({ size: Math.max(9, Math.round((p.size - 1) * 100) / 100) }),
		zoomReset: () => set({ size: 11.92, lineHeight: 18 }),
		rename: () => doc && rename(doc),
		auto: () => doc && toggleAuto(doc.id),
		sidebar: () => set({ sidebar: !p.sidebar }),
		output: () => set({ output: !p.output }),
		settings: () => show("Settings"),
		home: () => show("Home"),
		editor: () => show("Editor"),
		copy,
		clear,
		launch,
		folder: () => pick(),
		wrap: () => set({ wrap: !p.wrap }),
		map: () => set({ map: !p.map }),
		problems: () => {
			show("Editor");
			select("Problems");
			set({ output: true });
		},
		find: () => focused.current?.getAction("actions.find")?.run(),
		replace: () =>
			focused.current?.getAction("editor.action.startFindReplaceAction")?.run(),
		execute: async () => {
			if (!io.runtime) return log(unavailable, "Warning", true, "Relapse");
			if (!doc) return log("Open a script tab to execute.", "Warning", true, "Relapse");
			const activeTargets = selectedTargets.filter((s) =>
				relapseClients.some((c) => c.socketPath === s && c.ready),
			);
			const summary = await io.runtime.execute(
				model(doc).getValue(),
				base(doc.id),
				activeTargets.length > 0 ? activeTargets : undefined,
			);
			log(summary, "Success", true, "Relapse");
		},
	};

	const names: Record<string, string> = {
		...labels,
		rename: "Rename script",
		auto: auto.includes(active)
			? "Remove from Autoexecute"
			: "Add to Autoexecute",
		split: p.split ? "Close side editor" : "Open new .lua tab to the side",
		copy: "Copy script",
		clear: "Clear script",
		launch: "Launch Roblox",
		folder: "Open folder",
		wrap: "Toggle word wrap",
		map: "Toggle minimap",
		problems: "Show problems",
		find: "Find",
		replace: "Replace",
		execute: io.runtime ? "Execute active script" : "Execute unavailable · Desktop app required",
	};

	const go = (key: string) => () => run(commands[key]);

	commands.palette = () =>
		overlay({
			actions: [
				...Object.keys(commands)
					.filter((k) => k !== "palette")
					.map((k) => ({ name: names[k] || k, hint: p.keys[k], run: go(k) })),
				...[
					...new Set([
						...tabs.map((t) => t.id),
						...[...items.keys()].filter((id) => !items.get(id)),
						...recent,
						...favorites,
					]),
				].map((id) => ({
					name: base(id),
					hint: parent(id),
					run: () => run(() => open(id)),
				})),
			],
		});

	// Initial bootstrap
	useEffect(() => {
		const onResize = () => resize([innerWidth, innerHeight]);
		const unload = (e: BeforeUnloadEvent) => {
			if (!win && dirty.current) {
				e.preventDefault();
				e.returnValue = true;
			}
		};
		window.addEventListener("resize", onResize);
		window.addEventListener("beforeunload", unload);
		const stop = win?.onCloseRequested(async (e) => {
			if (!dirty.current) return;
			e.preventDefault();
			if (
				await io.confirmAction("Discard all unsaved changes and quit Relapse?")
			)
				await win.destroy();
		});
		run(async () => {
			await refresh().catch(fail);
			const docs: Doc[] = [];
			for (const path of restored) {
				try {
					docs.push(await get(path));
				} catch (e) {
					fail(e);
				}
			}
			setTabs((old) => [
				...docs,
				...old.filter((t) => !docs.some((d) => d.id === t.id)),
			]);
			activate(
				docs.find((d) => d.id === last)?.id ||
					docs.find((d) => d.id === other)?.id ||
					docs[0]?.id ||
					"",
			);
			log(base(root) + " is ready", "Success");
			if (
				docs.length &&
				!recent.length &&
				localStorage.getItem("recent") === null
			)
				history(docs.map((d) => d.id));
			if (docs.length)
				log(
					"Restored " +
						docs.length +
						" script" +
						(docs.length === 1 ? "" : "s"),
					"Info",
					false,
					"Editor",
				);
			log(
				io.native
					? "Luau syntax checks available"
					: "Browser preview · Desktop syntax checks unavailable",
				"Info",
				false,
				"Language",
			);
			loading(false);
			window.setTimeout(() => display(false), 300);
		});
		return () => {
			stop?.then((f) => f());
			window.removeEventListener("resize", onResize);
			window.removeEventListener("beforeunload", unload);
		};
	}, []);

	// Relapse backend live clients, output redirection, and console streaming
	useEffect(() => {
		if (!io.native) return;
		let alive = true;
		const unsubs: (() => void)[] = [];

		io.relapseClients()
			.then((list) => {
				if (alive) setRelapseClients(list);
			})
			.catch(() => {});

		io.onRelapseClients((list) => {
			if (!alive) return;
			setRelapseClients(list);
			setSelectedTargets((prev) =>
				prev.filter((s) => list.some((c) => c.socketPath === s)),
			);
			// Run UI Autoexecute queue once per ready client session
			const queued = autoRef.current;
			if (queued.length > 0) {
				for (const c of list) {
					if (!c.ready || c.session <= 0) continue;
					const key = `${c.socketPath}:${c.session}`;
					if (executedSessions.current.has(key)) continue;
					executedSessions.current.add(key);
					for (const scriptPath of queued) {
						io.read(scriptPath)
							.then((src) =>
								io.relapseExecute(src, base(scriptPath), [c.socketPath]),
							)
							.then(() =>
								log(
									`Autoexecuted ${base(scriptPath)} on ${c.profile}`,
									"Success",
									false,
									c.profile,
								),
							)
							.catch((e) =>
								log(
									`Autoexecute ${base(scriptPath)} failed: ${String(e).replace(/^Error: /, "")}`,
									"Error",
									false,
									c.profile,
								),
							);
					}
				}
			}
		}).then((u) => {
			if (alive) unsubs.push(u);
			else u();
		});

		io.onRelapseLog((ev) => {
			if (!alive) return;
			log(ev.text, ev.level || "Info", false, ev.profile || "Relapse");
		}).then((u) => {
			if (alive) unsubs.push(u);
			else u();
		});

		io.onRelapseConsoleClear(() => {
			if (alive) append([]);
		}).then((u) => {
			if (alive) unsubs.push(u);
			else u();
		});

		return () => {
			alive = false;
			for (const u of unsubs) u();
		};
	}, [log]);

	useEffect(() => {
		if (!io.native) return;
		io.relapseSetOutputRedirect(p.redirectOutput).catch(() => {});
	}, [p.redirectOutput]);

	// Debounced persistence (avoids disk writes during drag/slider frames).
	// Unchanged values are skipped before JSON.stringify, since prefs can hold a
	// background image of several megabytes.
	const stored = useRef<Record<string, unknown>>({});
	useEffect(() => {
		if (busy) return;
		const id = window.setTimeout(() => {
			try {
				for (const [k, v] of Object.entries({
					root,
					tabs: tabs
						.map((t) => t.id)
						.filter((tid) => !tid.startsWith("untitled:")),
					active,
					auto,
					other,
					right,
					prefs: p,
					expanded,
					stars: favorites,
					recent: recent.slice(0, p.limit),
					ratio,
				})) {
					if (stored.current[k] === v) continue;
					const value = JSON.stringify(v);
					if (localStorage.getItem(k) !== value) localStorage.setItem(k, value);
					stored.current[k] = v;
				}
			} catch (e) {
				fail(e);
			}
		}, 240);
		return () => clearTimeout(id);
	}, [
		busy,
		tabs,
		active,
		p,
		root,
		expanded,
		favorites,
		recent,
		ratio,
		auto,
		other,
		right,
	]);

	// Ref-backed single global keydown handler (zero re-bind churn per render)
	const keyStateRef = useRef({
		page,
		menu,
		quickPop,
		busy,
		modal,
		doc,
		keys: p.keys,
		rename,
		go,
	});
	keyStateRef.current = {
		page,
		menu,
		quickPop,
		busy,
		modal,
		doc,
		keys: p.keys,
		rename,
		go,
	};

	useEffect(() => {
		const handler = (e: KeyboardEvent) => {
			const st = keyStateRef.current;
			if (st.page === "Clients" && document.querySelector(".artDialog[open]"))
				return;
			if (st.menu) {
				if (e.key === "Escape") context(null);
				return;
			}
			if (st.quickPop && e.key === "Escape") {
				setQuickPop(false);
				return;
			}
			if (
				st.busy ||
				st.modal ||
				(e.target as HTMLElement)?.dataset?.capture === "true"
			)
				return;
			if (e.key === "Escape") {
				display(false);
				show("Editor");
				return;
			}
			if (e.key === "F2" && st.page === "Editor" && st.doc) {
				e.preventDefault();
				e.stopPropagation();
				st.rename(st.doc);
				return;
			}
			const pressed = combo(e);
			const key = Object.keys(st.keys).find((k) => pressed === st.keys[k]);
			if (key) {
				e.preventDefault();
				e.stopPropagation();
				if (!e.repeat) st.go(key)();
			}
		};
		window.addEventListener("keydown", handler, true);
		return () => window.removeEventListener("keydown", handler, true);
	}, []);

	// Debounced Luau diagnostics
	useEffect(() => {
		report((previous) => (previous.length ? [] : previous));
		if (!doc) return;
		const md = model(doc);
		if (!p.lint || active.endsWith(".txt")) {
			markers(doc, []);
			return;
		}
		let pending = 0,
			version = 0;
		const delay = p.perfMode ? Math.max(700, p.lintDelay) : p.lintDelay;
		function schedule() {
			const generation = ++version;
			clearTimeout(pending);
			pending = window.setTimeout(async () => {
				try {
					const data =
						md.getValueLength() > 500000
							? []
							: await io.diagnose(md.getValue());
					if (version !== generation || md.isDisposed()) return;
					report((previous) =>
						!previous.length && !data.length ? previous : data,
					);
					markers(doc!, data);
				} catch (e) {
					if (version === generation) fail(e);
				}
			}, delay);
		}
		schedule();
		const listener = md.onDidChangeContent(schedule);
		return () => {
			listener.dispose();
			version++;
			clearTimeout(pending);
		};
	}, [active, p.lint, p.lintDelay, p.perfMode]);

	useEffect(() => {
		document
			.querySelector(".tab.current")
			?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [active, size, p.scale, p.width, p.sidebar]);

	const scale = p.scale / 100,
		w = size[0] / scale,
		h = size[1] / scale;
	const clamp = (x: number, min: number, maxVal: number) =>
		Math.max(min, Math.min(x, maxVal));
	const width = clamp(p.width, 178, Math.max(200, w - 420)),
		height = max ? h - 220 : clamp(p.height, 90, Math.max(120, h - 270));

	function grip(mode: string) {
		return (
			<hr
				aria-label={"Resize " + mode}
				aria-orientation={mode === "horizontal" ? "horizontal" : "vertical"}
				className={"grip " + mode}
				onDoubleClick={() =>
					mode === "vertical"
						? set({ width: defaults.width })
						: mode === "horizontal"
							? set({ height: defaults.height })
							: divide(50)
				}
				onPointerDown={(e) => {
					const rect = e.currentTarget.parentElement!.getBoundingClientRect(),
						startY = e.clientY;
					let frame = 0;
					function move(ev: PointerEvent) {
						if (frame) return;
						frame = window.requestAnimationFrame(() => {
							frame = 0;
							if (mode === "vertical")
								set({ width: clamp(ev.clientX / scale, 178, w - 420) });
							else if (mode === "horizontal") {
								maximize(false);
								set({
									height: clamp(
										height + (startY - ev.clientY) / scale,
										90,
										h - 270,
									),
								});
							} else
								divide(
									clamp(((ev.clientX - rect.left) * 100) / rect.width, 20, 80),
								);
						});
					}
					window.addEventListener("pointermove", move);
					window.addEventListener(
						"pointerup",
						() => {
							window.removeEventListener("pointermove", move);
							if (frame) window.cancelAnimationFrame(frame);
						},
						{ once: true },
					);
				}}
			/>
		);
	}

	const action = (
		key: string,
		Icon: typeof Save,
		text = "",
		disabled = false,
	) => (
		<button
			type="button"
			disabled={disabled}
			title={(names[key] || key) + (p.keys[key] ? " · " + p.keys[key] : "")}
			onClick={go(key)}
		>
			<Icon />
			{text && <span>{text}</span>}
		</button>
	);

	const recentFiles = useMemo(
		() => recent.slice(0, p.limit),
		[recent, p.limit],
	);
	const errors = useMemo(
		() => issues.filter((i) => i.error).length,
		[issues],
	);

	const styleVars = useMemo(
		() =>
			({
				...surface(activeTheme, p.accent, {
					surfaceOpacity: p.surfaceOpacity,
					opacity: p.opacity,
					blur: p.blur,
					bgBlur: p.bgBlur,
					bgOpacity: p.bgOpacity,
					bgDim: p.bgDim,
					radius: p.radius,
					animPreset: p.animPreset,
					motion: p.motion,
					reduce: p.reduce,
					perfMode: p.perfMode,
					hasBackdrop,
				}),
				zoom: scale,
				height: h,
				width: w,
			}) as React.CSSProperties,
		[activeTheme, p, hasBackdrop, scale, h, w],
	);

	function pane(d: Doc, primary: boolean) {
		const selected = d.id === active;
		const cursorRef = primary ? leftCursor : rightCursor;
		const langLabel = d.id.endsWith(".lua")
			? "Lua"
			: d.id.endsWith(".txt")
				? "Text"
				: "Luau";
		const crumbParts = d.id.startsWith("untitled:")
			? [d.origin || "Drafts"]
			: parent(d.id).split(/[\\/]/).filter(Boolean).slice(-3);

		return (
			<div
				className={"document grow " + (selected ? "chosen" : "")}
				style={primary && side ? { flex: "0 0 " + ratio + "%" } : undefined}
			>
				<div
					role="toolbar"
					aria-label="Pane controls"
					className="crumb row"
					key={d.id}
					onContextMenu={(e) => {
						e.preventDefault();
						context({ d, x: e.clientX, y: e.clientY });
					}}
				>
					{crumbParts.map((seg, idx) => (
						<span key={seg + idx} className="crumbSeg row">
							{idx > 0 && <ChevronRight />}
							<span>{seg}</span>
						</span>
					))}
					<ChevronRight />
					<button
						type="button"
						className="crumbFile"
						title={d.id}
						onClick={() => focus(d.id)}
					>
						{base(d.id)}
					</button>
					{d.dirty && <i className="dirtyDot" />}
					<div className="grow" />
					{selected && issues.length > 0 && (
						<button
							type="button"
							className={"crumbIssues row " + (errors ? "Error" : "Warning")}
							title="View diagnostics in Problems"
							onClick={go("problems")}
						>
							<TriangleAlert />
							<span>{issues.length}</span>
						</button>
					)}
					{side && (
						<button
							type="button"
							className="paneClose"
							title={"Close pane tab " + base(d.id)}
							onClick={() => run(() => close(d))}
						>
							<X />
						</button>
					)}
				</div>
				<Editor
					doc={d}
					p={p}
					theme={activeTheme}
					hasBackdrop={hasBackdrop}
					primary={primary}
					selected={selected}
					cursor={(text) => {
						if (cursorRef.current) cursorRef.current.textContent = text;
					}}
					focus={(ed) => {
						focused.current = ed;
						if (!selected) focus(d.id);
					}}
					change={() => changed(d)}
					onBlurSave={() => {
						if (
							p.autoSave === "blur" &&
							d.dirty &&
							!d.id.startsWith("untitled:")
						) {
							run(() => saveDoc(d, false, true));
						}
					}}
				/>
				<div className="paneFoot row">
					<span>{langLabel}</span>
					<i />
					<span>UTF-8</span>
					<i />
					<span>Spaces: {p.indent}</span>
					<div className="grow" />
					<span ref={cursorRef}>Ln 1, Col 1</span>
				</div>
			</div>
		);
	}

	const still =
		!p.motion || p.reduce || p.perfMode || p.animPreset === "off";

	// Switching scripts slides the code in from the side the tab is on
	const lastTab = useRef(-1);
	useLayoutEffect(() => {
		const to = tabs.findIndex((t) => t.id === active);
		const from = lastTab.current;
		lastTab.current = to;
		if (still || side || from < 0 || to < 0 || from === to) return;
		document.querySelector(".document.chosen .pane")?.animate(
			[
				{
					opacity: 0,
					transform: `translateX(${to > from ? 28 : -28}px)`,
				},
				{ opacity: 1, transform: "none" },
			],
			{ duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
		);
	}, [active]);

	const explorer = {
		toggle: useStable((id: string) => {
			const dirs = expanded.includes(id)
				? expanded.filter((d) => d !== id)
				: [...expanded, id];
			expand(dirs);
			run(() => refresh(root, dirs));
		}),
		queue: useStable(toggleAuto),
		open: useStable((id: string) => {
			run(() => open(id));
		}),
		star: useStable((id: string) =>
			pin(
				favorites.includes(id)
					? favorites.filter((k) => k !== id)
					: [...favorites, id],
			),
		),
		create: useStable(createEntry),
		refresh: useStable(() => {
			run(() => refresh());
		}),
		pick: useStable(() => {
			run(commands.folder);
		}),
		runGit: useStable(runGit),
		runTool: useStable(runTool),
	};

	const terminal = {
		jump: useStable((item: Issue) => {
			const ed = focused.current;
			ed?.setPosition({ lineNumber: item.line, column: item.col });
			ed?.revealLineInCenter(item.line);
			ed?.focus();
		}),
		copy: useStable((text: string) => {
			run(async () => {
				await io.copy(text);
				notify("Messages copied");
				clearTimeout(timer.current);
				timer.current = window.setTimeout(() => notify(""), 1500);
			});
		}),
		clear: useStable(() => append([])),
		toggle: useStable(() => maximize(!max)),
		close: useStable(() => {
			run(commands.output);
		}),
	};

	const rootClasses = [
		activeTheme.light ? "Light" : "Dark",
		still ? "still" : "",
		p.focus ? "focus" : "",
		p.contrast ? "contrast" : "",
		hasBackdrop ? "has-backdrop" : "",
		seeThrough ? "see-through" : "",
		p.floatingLayout ? "floating" : "",
		p.compactChrome ? "compact" : "",
		p.perfMode ? "perf" : "",
	]
		.filter(Boolean)
		.join(" ");

	return (
		<main className={rootClasses} style={styleVars}>
			<Backdrop p={p} theme={activeTheme} />

			{/* Row 1: Sleek Top Titlebar */}
			<header className="topbar row" data-tauri-drag-region="">
				<div className="brand row" data-tauri-drag-region="">
					<Mark onClick={() => show("Home")} />
					<b data-tauri-drag-region="">Relapse</b>
					<i />
					<span className="subMeta" data-tauri-drag-region="">
						{base(root)} workspace
						{activeTheme.category === "holiday" ? ` · ${activeTheme.name}` : ""}
					</span>
				</div>
				<div className="grow" data-tauri-drag-region="" />
				<button
					type="button"
					className="commandMini"
					title={`Command palette · ${p.keys.palette}`}
					onClick={go("palette")}
				>
					<Search />
					<span>Commands</span>
					<kbd>{p.keys.palette}</kbd>
				</button>
				<button
					type="button"
					className={page === "Clients" ? "selected" : ""}
					title={`Clients · ${p.keys.clients}`}
					onClick={() => show(page === "Clients" ? "Editor" : "Clients")}
				>
					<Monitor />
				</button>
				<button
					type="button"
					className={quickPop ? "selected" : ""}
					title="Quick theme, transparency & blur"
					onClick={() => setQuickPop((v) => !v)}
				>
					<Palette />
				</button>
				{action("sidebar", PanelLeft)}
				{action("output", PanelBottom)}
				<button
					type="button"
					className={page === "Settings" ? "selected" : ""}
					title={`Settings · ${p.keys.settings}`}
					onClick={() => show(page === "Settings" ? "Editor" : "Settings")}
				>
					<Settings2 />
				</button>
				{win && (
					<>
						<i />
						<button
							type="button"
							title="Minimize"
							onClick={() => win.minimize()}
						>
							<Minus />
						</button>
						<button
							type="button"
							title="Maximize or restore"
							onClick={() => win.toggleMaximize()}
						>
							<Square />
						</button>
						<button
							type="button"
							className="quit"
							title="Close window"
							onClick={() => win.close()}
						>
							<X />
						</button>
					</>
				)}
			</header>

			{/* Row 2: Unified Nav + Tab Strip (matches reference layout!) */}
			<div className="subbar row">
				<nav className="navCluster row">
					{(
						[
							["Home", House],
							["Editor", CodeXml],
							...(p.plugins.hub ? [["Online", Globe]] : []),
						] as [string, typeof House][]
					).map(([label, Icon]) => (
						<button
							key={label}
							type="button"
							title={label}
							className={page === label ? "selected" : ""}
							onClick={() => show(label)}
						>
							<Icon />
							<span>{label}</span>
						</button>
					))}
					<Glider className="navPill" target=".selected" watch={page} />
				</nav>

				<div className="row tabs grow">
					<div
						role="tablist"
						aria-label="Open scripts"
						className="row grow tablist"
						onDoubleClick={(e) => {
							if (p.doubleClickNewTab && e.target === e.currentTarget) add();
						}}
						onWheel={(e) => {
							if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY;
						}}
					>
						{tabs.map((t) => (
							<div
								role="toolbar"
								aria-label={base(t.id)}
								key={t.id}
								onAuxClick={(e) => {
									if (p.middleClickClose && e.button === 1) {
										e.preventDefault();
										run(() => close(t));
									}
								}}
								onContextMenu={(e) => {
									e.preventDefault();
									context({ d: t, x: e.clientX, y: e.clientY });
								}}
								className={
									"tab row " +
									(t === doc ? "current" : t === side ? "beside" : "")
								}
							>
								<button
									type="button"
									title={t.id}
									onClick={() => focus(t.id)}
								>
									<Lua id={t.id} />
									<span>{base(t.id)}</span>
								</button>
								<button
									type="button"
									className={t.dirty ? "dirty" : ""}
									title={"Close " + base(t.id)}
									onClick={() => run(() => close(t))}
								>
									<X />
								</button>
							</div>
						))}
						{action("new", Plus)}
						<Glider
							className="tabLine"
							target=".current"
							watch={active + tabs.length}
						/>
					</div>
					{action("split", Columns2)}
					{action("palette", Ellipsis)}
				</div>
			</div>

			{/* Main Editor Body */}
			<div
				className={"body row grow " + (page === "Editor" ? "here" : "away")}
				inert={page !== "Editor" || splash}
			>
				{p.sidebar && (
					<aside className="sidebar" style={{ width }}>
						<Explorer
							{...explorer}
							auto={auto}
							key={root}
							root={root}
							items={items}
							expanded={expanded}
							active={active}
							favorites={favorites}
							recent={recentFiles}
							plugins={p.plugins}
							gitBranch={gitBranch}
							openOnline={openOnline}
							onOpenRelapseDir={io.native ? openRelapseDir : undefined}
							onSyncAutoexec={io.native ? syncActiveToAutoexec : undefined}
							relapseConnected={relapseClients.some((c) => c.ready)}
						/>
						<div className="sideFoot">{version}</div>
						{grip("vertical")}
					</aside>
				)}

				<article className="workspace grow">
					{doc ? (
						<div className="row panes grow">
							{pane(side && right ? side : doc, true)}
							{side && (
								<>
									{grip("split")}
									{pane(right ? doc : side, false)}
								</>
							)}
						</div>
					) : (
						<div className="empty grow">
							<Mark size={56} />
							<h2>Relapse</h2>
							<p>Liberation Mono · Luau Workspace</p>
							<div className="row emptyActions">
								{action("new", FilePlus2, "New script")}
								{action("open", FolderOpen, "Open script")}
								{p.plugins.hub && action("online", Globe, "Online Hub")}
							</div>
						</div>
					)}

					{p.output && (
						<section className="output" style={{ height }}>
							{grip("horizontal")}
							<Console
								{...terminal}
								logs={logs}
								issues={issues}
								view={view}
								select={select}
								filename={base(active)}
								paused={
									!p.lint ||
									!io.native ||
									!doc ||
									active.endsWith(".txt") ||
									model(doc).getValueLength() > 500000
								}
								max={max}
							/>
						</section>
					)}

					{/* Reference-matched Bottom Action Bar */}
					<div className="row actions">
						{!p.sidebar && <span className="sideFoot">{version}</span>}
						{action("open", FolderOpen, "Open")}
						{action("save", Save, "Save", !doc)}
						{action("copy", Copy, "Copy", !doc)}
						{action("clear", Trash2, "Clear", !doc)}
						{p.plugins.tools && (
							<button
								type="button"
								disabled={!doc}
								title={`Format Luau · ${p.keys.format}`}
								onClick={() => runTool("format")}
							>
								<Wand2 />
								<span>Format</span>
							</button>
						)}
						<div className="grow" />
						<div className="clientPill row">
							<button
								type="button"
								className="clientStatus"
								title="Open Clients & Profiles"
								onClick={() => show("Clients")}
							>
								<span
									className={
										"statusDot " +
										(relapseClients.some((c) => c.ready)
											? "live"
											: relapseClients.some((c) => c.state !== "disconnected")
												? "warn"
												: "")
									}
								/>
								<b>
									{(() => {
										const ready = relapseClients.filter((c) => c.ready).length;
										const waiting = relapseClients.filter(
											(c) => !c.ready && c.state !== "disconnected",
										).length;
										if (ready > 0) return `${ready} ready`;
										if (waiting > 0) return `${waiting} waiting`;
										return "No clients";
									})()}
								</b>
								<small>
									{selectedTargets.length > 0
										? `${selectedTargets.length} pinned`
										: "Click to manage"}
								</small>
							</button>
							<button
								type="button"
								className="clientRefresh"
								title="Rescan Relapse sockets"
								onClick={() =>
									run(async () => {
										const list = await io.relapseRefresh();
										setRelapseClients(list);
										const ready = list.filter((c) => c.ready).length;
										log(
											ready > 0
												? `Found ${ready} ready Relapse client${ready === 1 ? "" : "s"}`
												: list.length > 0
													? `${list.length} Relapse client${list.length === 1 ? "" : "s"} waiting for a game`
													: "No Relapse sockets found in /tmp",
											ready > 0 ? "Success" : "Info",
											true,
											"Relapse",
										);
									})
								}
							>
								<RefreshCw />
							</button>
						</div>
						<button
							type="button"
							className="execute"
							aria-disabled={!io.runtime || !doc}
							aria-description={io.runtime ? undefined : unavailable}
							title={
								io.runtime
									? `Execute active script · ${p.keys.execute}`
									: unavailable
							}
							onClick={go("execute")}
						>
							<Play fill="currentColor" />
							Execute{!io.runtime && <LockKeyhole />}
						</button>
					</div>
				</article>
			</div>

			{/* Quick Appearance & Glass Popover */}
			{quickPop && (
				<div
					className="menuLayer"
					onPointerDown={(e) => {
						if (e.target === e.currentTarget) setQuickPop(false);
					}}
				>
					<div className="quickPop sheet">
						<div className="row quickHead">
							<b>Quick Theme & Glass</b>
							<div className="grow" />
							<button
								type="button"
								onClick={() => {
									setQuickPop(false);
									show("Settings");
								}}
							>
								All settings
							</button>
						</div>
						<div className="quickThemes scroll">
							{themeSections(p.customThemes).map(({ title, themes }) => (
								<div className="themeGroup" key={title}>
									<h3>{title}</h3>
									<div className="themeGrid">
										{themes.map((t) => (
											<ThemeButton key={t.id} t={t} p={p} set={set} />
										))}
									</div>
								</div>
							))}
						</div>
						<label className="quickSlider row">
							<span>Transparency</span>
							<input
								type="range"
								min={15}
								max={100}
								value={p.surfaceOpacity}
								onChange={(e) =>
									set(transparency(p, e.currentTarget.valueAsNumber))
								}
							/>
							<code>{p.surfaceOpacity}%</code>
						</label>
						<label className="quickSlider row">
							<span>Blur</span>
							<input
								type="range"
								min={0}
								max={36}
								value={p.blur}
								onChange={(e) =>
									set({ blur: e.currentTarget.valueAsNumber })
								}
							/>
							<code>{p.blur}px</code>
						</label>
						<label className="quickSlider row">
							<span>Roundness</span>
							<input
								type="range"
								min={0}
								max={18}
								value={p.radius}
								onChange={(e) =>
									set({ radius: e.currentTarget.valueAsNumber })
								}
							/>
							<code>{p.radius}px</code>
						</label>
					</div>
				</div>
			)}

			{/* Overlay Views */}
			{page === "Settings" && (
				<Settings
					p={p}
					set={set}
					folder={root}
					pick={go("folder")}
					reset={() => run(() => pick(demo))}
					clear={() => history([])}
					back={go("editor")}
					notify={(msg, kind) => log(msg, kind || "Info", true, "Settings")}
					onOpenRelapseDir={io.native ? openRelapseDir : undefined}
					restore={() =>
						run(async () => {
							if (
								await io.confirmAction(
									"Reset preferences, folder and shortcuts?",
								)
							) {
								prefs({ ...defaults, launch: platformLaunch });
								divide(50);
								maximize(false);
								await pick(demo);
							}
						})
					}
				/>
			)}

			{page === "Online" && (
				<Online
					initialTab={onlineTab}
					back={go("editor")}
					openCode={openCodeTab}
					insertCode={(code) => {
						if (!doc) return openCodeTab("snippet.luau", code, "Snippets");
						insertEditorText(focused.current, doc, code);
						show("Editor");
						log("Inserted snippet into " + base(doc.id), "Success", true);
					}}
					copy={(code) =>
						run(async () => {
							await io.copy(code);
							log("Script copied to clipboard", "Success", true, "Online");
						})
					}
					notify={(msg, kind) => log(msg, kind || "Info", true, "Online")}
				/>
			)}

			{page === "Clients" && (
				<Clients
					clients={relapseClients}
					selectedTargets={selectedTargets}
					onToggleTarget={toggleTarget}
					onClearTargets={() => setSelectedTargets([])}
					launcherPath={p.launcherPath}
					onOpenRelapseDir={openRelapseDir}
					back={go("editor")}
					notify={(msg, kind) => log(msg, kind || "Info", true, "Relapse")}
					copy={(text) =>
						run(async () => {
							await io.copy(text);
							log("Copied to clipboard", "Success", true, "Clients");
						})
					}
				/>
			)}

			{page === "Home" && (
				<div className="home scroll">
					<section>
						<Mark size={56} />
						<h1>Relapse</h1>
						<p>
							Lua &amp; Luau workspace · Liberation Mono 11.92px · {activeTheme.name}
						</p>
						<div className="row homeActions">
							{action("new", FilePlus2, "New script")}
							{action("open", FolderOpen, "Open script")}
							{action("folder", FolderOpen, "Open folder")}
							{p.plugins.hub && action("online", Globe, "Online Hub")}
							{action("launch", Play, "Launch Roblox")}
						</div>
						<h3>Recent scripts</h3>
						{recentFiles.map((id) => (
							<button
								type="button"
								key={id}
								onClick={() => run(() => open(id))}
							>
								<Clock3 />
								{base(id)}
								<span className="grow">{parent(id)}</span>
								<ArrowRight />
							</button>
						))}
						{!recentFiles.length && <p>Opened scripts will appear here.</p>}
						{action("editor", ArrowRight, "Return to editor")}
					</section>
				</div>
			)}

			{/* Rich Tab Context Menu */}
			{menu && (
				<div
					className="menuLayer"
					role="menu"
					aria-label="Tab actions"
					onPointerDown={(e) => {
						if (e.target === e.currentTarget) context(null);
					}}
					onContextMenu={(e) => {
						e.preventDefault();
						context(null);
					}}
				>
					<div
						className="tabMenu sheet"
						style={{
							left: clamp(menu.x / scale, 6, w - 234),
							top: clamp(menu.y / scale, 6, h - 250),
						}}
					>
						<button
							type="button"
							onClick={() => {
								context(null);
								rename(menu.d);
							}}
						>
							<Pencil />
							Rename
						</button>
						<button
							type="button"
							onClick={() => {
								context(null);
								duplicateTab(menu.d);
							}}
						>
							<CopyPlus />
							Duplicate tab
						</button>
						<button
							type="button"
							onClick={() => {
								context(null);
								run(async () => {
									await io.copy(menu.d.id);
									log("Copied script path", "Success", true);
								});
							}}
						>
							<Copy />
							Copy path
						</button>
						<button
							type="button"
							onClick={() => {
								context(null);
								toggleAuto(menu.d.id);
							}}
						>
							<Zap />
							{auto.includes(menu.d.id)
								? "Remove from Autoexecute"
								: "Add to Autoexecute"}
						</button>
						<button
							type="button"
							onClick={() => {
								context(null);
								run(() => closeOthers(menu.d));
							}}
						>
							<Wrench />
							Close other tabs
						</button>
						<button
							type="button"
							onClick={() => {
								context(null);
								run(() => close(menu.d));
							}}
						>
							<X />
							Close tab
						</button>
					</div>
				</div>
			)}

			{toast && (
				<button
					type="button"
					className="toast sheet"
					onClick={() => notify("")}
				>
					{toast}
					<X />
				</button>
			)}

			{modal && <Overlay modal={modal} close={() => overlay(null)} />}

			{splash && (
				<div className="splash">
					<section>
						<Mark size={56} />
						<h1>Relapse</h1>
						<div className="row">
							{busy ? "Opening workspace…" : "Workspace ready"}
							<div className="grow" />
							{version}
						</div>
						<div className="progress" />
						<button type="button" onClick={() => display(false)}>
							Skip <ArrowRight />
						</button>
					</section>
				</div>
			)}
		</main>
	);
}

guardSelection();
detectScrollbars();
createRoot(document.getElementById("root")!).render(<App />);
