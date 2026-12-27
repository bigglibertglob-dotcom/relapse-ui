import { getCurrentWindow } from "@tauri-apps/api/window";
import {
	ArrowRight,
	Keyboard,
	ChevronRight,
	CodeXml,
	CircleCheck,
	CircleX,
	Columns2,
	Copy,
	CopyPlus,
	FilePlus2,
	FolderOpen,
	Globe,
	House,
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
import { delayedSaves, prepareText, recoveryDraft, savedLayout } from "./documents";
import { useEditorModule } from "./useEditorModule";
import { Explorer, Lua } from "./Explorer";
import { Home } from "./Home";
import * as io from "./io";
import { Mark } from "./Mark";
import { detectScrollbars, Glider, guardSelection, useStable, useTabMotion } from "./Motion";
import { Online } from "./Online";
import { type Modal, Overlay, Popup } from "./Overlay";
import { useRecovery } from "./recovery";
import { RecoveryList } from "./RecoveryList";
import { workspaceStore, type Recovery } from "./workspaceStore";
import { ResizeGrip } from "./ResizeGrip";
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
	parent,
	type Prefs,
	transparency,
	valid,
} from "./state";
import "./style.css";
import "./motion.css";
import "./workspace.css";
import { ThemeButton } from "./ThemePicker";
import { seasonalThemeId, surface, themeFor, themeSections } from "./themes";

const version = "v1.0.0";
const win = io.native ? getCurrentWindow() : null;
const platformLaunch = "Desktop";
const rawSaved = load<Record<string, unknown> | null>("prefs", null);
const migrated = migratePrefs(rawSaved, platformLaunch);
const seasonal = themeFor(seasonalThemeId());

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
const restoredSide = start.split ? load("other", "") : "";
if (
	!restoredSide ||
	!restored.includes(restoredSide) ||
	!restored.includes(last) ||
	last === restoredSide
)
	start.split = false;
const unavailable =
	"Open the Relapse desktop app to execute scripts on connected clients.";
const now = () => new Date().toLocaleTimeString("en-GB");
const globalCommands = new Set(["palette", "home", "editor", "settings", "online", "clients", "new", "open", "folder"]);

function App() {
	const [savedPrefs, prefs] = useState<Prefs>(start),
		[seasonalOverride, setSeasonalOverride] = useState(
			!!(start.autoHoliday && seasonal.holiday),
		),
		[page, show] = useState("Home"),
		[onlineTab, setOnlineTab] = useState<"library" | "github" | "snippets">(
			"library",
		),
		[busy, loading] = useState(true),
		[splash, display] = useState(start.splash);
	const {engine, loadError, retry} = useEditorModule(page === "Editor");
	const {Editor,model,moveModel,dispose,replaceModelText,markers,insertEditorText} = engine;

	const p = useMemo(
		() =>
			seasonalOverride && savedPrefs.autoHoliday
				? { ...savedPrefs, theme: seasonal.id, accent: seasonal.accent }
				: savedPrefs,
		[seasonalOverride, savedPrefs],
	);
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

	const [other, companion] = useState(start.split ? restoredSide : "");
	const [right, onRight] = useState(
		start.split && load<boolean>("right", false),
	);
	const [auto, queue] = useState(load<string[]>("auto", []));
	const [menu, context] = useState<{ d: Doc; x: number; y: number } | null>(
		null,
	);
	const [quickPop, setQuickPop] = useState(false);
	const [settingsSection, setSettingsSection] = useState("Appearance");
	const settingsOrigin = useRef("Home");
	function openSettings(section = "Appearance") {
		if (page !== "Settings") settingsOrigin.current = page === "Home" ? "Home" : "Editor";
		setSettingsSection(section);
		show("Settings");
	}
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
		focused = useRef<editor.IStandaloneCodeEditor | null>(null),
		count = useRef(0);
	const [saves] = useState(delayedSaves);
	const writing = useRef(new Set<string>());
	const [persisted, setPersisted] = useState<Prefs | null>(null);
	const [storageError, setStorageError] = useState(false);
	const currentTabs = useRef(tabs);
	currentTabs.current = tabs;

	const [size, resize] = useState([innerWidth, innerHeight]),
		[ratio, divide] = useState(load("ratio", 50));

	const doc = tabs.find((t) => t.id === active);
	const dirty = useRef(false);
	dirty.current = tabs.some((t) => t.dirty);

	const activeTheme = useMemo(
		() => themeFor(p.theme, p.customThemes),
		[p.theme, p.customThemes],
	);

	const seeThrough = p.bgMode === "desktop" && p.surfaceOpacity < 100;
	const hasBackdrop =
		p.surfaceOpacity < 100 &&
		(seeThrough ||
			p.bgMode === "preset" ||
			p.bgMode === "holiday" ||
			(p.bgMode === "image" && !!p.bgImage.trim()));

	// The window itself is clear, so the page paints its own solid backing
	useLayoutEffect(() => {
		document.documentElement.style.background = document.body.style.background =
			seeThrough ? "transparent" : activeTheme.bg;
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

	const set = useCallback((patch: Partial<Prefs>) => {
		if (patch.theme || patch.accent || patch.autoHoliday === false)
			setSeasonalOverride(false);
		prefs((old) => ({ ...old, ...patch }));
	}, []);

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
	const {drafts, copies, dismiss} = useRecovery(fail);
	function restoreCopy(copy: Recovery) {
		const recovered = recoveryDraft(base(copy.path),copy.text,currentTabs.current.map(t=>t.id));
		drafts.track(recovered.id, () => recovered.text, copy.key);
		setTabs(old => [...old,recovered]);
		dismiss(copy.key);
		focus(recovered.id);
	}
	function discardCopy(copy: Recovery) {
		run(async () => {
			if (!await io.confirmAction(`Discard the recovery copy of ${base(copy.path)}?`)) return;
			await workspaceStore.remove("drafts",copy.key);
			dismiss(copy.key);
		});
	}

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
	const refreshCurrent = useStable(() => refresh());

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
				base(id) +
					" added to Autoexecute (runs when a Relapse client attaches).",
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
					if (currentTabs.current.some((t) => t.id === next))
						throw Error("This script is already open.");
					const current = currentTabs.current.find((t) => t.id === d.id);
					if (!current) return;
					await writeExclusive(d.id, next, () =>
						io.rename(d.id, next, current.saved),
					);
					moveModel(d.id, next);
					drafts.move(d.id, next);
					update(d, { id: next });
					const replace = (id: string) => (id === d.id ? next : id);
					const remap = (ids: string[]) => [...new Set(ids.map(replace))];
					activate(replace);
					companion(replace);
					pin(remap);
					history(remap);
					queue((old) => remap(old).filter((v) => /\.luau?$/i.test(v)));
					if (current.dirty && p.autoSave === "delay" && !untitled)
						saves.schedule(next, savePending);
					await refreshCurrent();
				}),
		});
	}

	function nextBlank(extension: string, prefix = "Untitled", text = "") {
		let id: string;
		do {
			id = `untitled:/${prefix}-${++count.current}${extension}`;
		} while (tabs.some((t) => t.id === id));
		return { id, text, saved: "", version: text ? 0 : 1, dirty: !!text };
	}

	function openCodeTab(filename: string, code: string, origin: string) {
		const cleanName =
			filename.replace(/[^a-zA-Z0-9._-]/g, "_") || "script.luau";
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
		if (copyDoc.dirty) drafts.track(copyDoc.id,() => text);
		setTabs((old) => [...old, copyDoc]);
		focus(copyDoc.id);
	}

	function update(d: Doc, patch: Partial<Doc>) {
		setTabs((old) => old.map((t) => (t.id === d.id ? { ...t, ...patch } : t)));
	}

	const previousTabs = useRef<Doc[]>([]);
	useEffect(() => {
		for (const old of previousTabs.current)
			if (!tabs.some((t) => t.id === old.id)) {
				saves.cancel(old.id);
				dispose(old.id);
			}
		previousTabs.current = tabs;
	}, [tabs]);
	useEffect(() => saves.clear, [p.autoSave]);

	useEffect(() => {
		if (!splash && page === "Editor" && !modal) focused.current?.focus();
		if (!busy && !splash && page === "Home" && !modal) {
			document
				.querySelector<HTMLButtonElement>(".welcome .resume")
				?.focus({ preventScroll: true });
		}
	}, [splash, page, busy]);

	const savePending = useStable((id: string) => {
		const current = tabs.find((t) => t.id === id);
		if (p.autoSave !== "delay" || !current?.dirty) return;
		if (writing.current.has(id)) saves.schedule(id, savePending);
		else run(() => saveDoc(current, false, true));
	});
	function changed(d: Doc) {
		const md = model(d);
		const isDirty = md.getAlternativeVersionId() !== d.version;
		if (isDirty) drafts.track(d.id, () => md.getValue(undefined,true));
		else void drafts.forget(d.id);
		if (isDirty !== d.dirty) update(d, { dirty: isDirty });
		if (isDirty && p.autoSave === "delay" && !d.id.startsWith("untitled:"))
			saves.schedule(d.id, savePending);
		else saves.cancel(d.id);
	}

	async function mayClose(docs: Doc[], message: string) {
		if (docs.some((d) => writing.current.has(d.id)))
			throw Error(
				"A file is still being saved. Try again when saving finishes.",
			);
		for (const d of docs) saves.cancel(d.id);
		if (!p.confirmClose || !docs.some((d) => d.dirty)) return true;
		if (await io.confirmAction(message)) return true;
		for (const d of docs) {
			if (d.dirty && p.autoSave === "delay" && !d.id.startsWith("untitled:"))
				saves.schedule(d.id, savePending);
		}
		return false;
	}

	async function close(target = doc) {
		const d = currentTabs.current.find((t) => t.id === target?.id);
		if (
			!d ||
			!(await mayClose([d], `Discard unsaved changes to ${base(d.id)}?`))
		)
			return;
		const rest = currentTabs.current.filter((t) => t.id !== d.id);
		void drafts.forget(d.id);
		setTabs((old) => old.filter((t) => t.id !== d.id));
		if (side && (d.id === active || d.id === other)) {
			activate(d.id === active ? other : active);
			companion("");
			onRight(false);
			set({ split: false });
		} else if (d.id === active)
			activate(
				rest[Math.max(0, tabs.findIndex((t) => t.id === d.id) - 1)]?.id || "",
			);
	}

	async function closeOthers(keep: Doc) {
		const others = currentTabs.current.filter((t) => t.id !== keep.id);
		if (
			!(await mayClose(others, "Discard unsaved changes in other open tabs?"))
		)
			return;
		if (!currentTabs.current.some((t) => t.id === keep.id)) return;
		const closing = new Set(others.map((t) => t.id));
		for (const id of closing) void drafts.forget(id);
		setTabs((old) => old.filter((t) => !closing.has(t.id)));
		activate(keep.id);
		companion("");
		onRight(false);
		if (p.split) set({ split: false });
	}

	async function writeExclusive(
		id: string,
		path: string,
		write: () => Promise<void>,
	) {
		if (writing.current.has(id) || writing.current.has(path))
			throw Error(
				"This file is still being saved. Try again when saving finishes.",
			);
		saves.cancel(id);
		writing.current.add(id);
		writing.current.add(path);
		try {
			await write();
		} finally {
			writing.current.delete(id);
			writing.current.delete(path);
		}
	}

	async function saveDoc(d: Doc, as = false, silent = false) {
		async function commit(path: string) {
			const current = currentTabs.current.find((t) => t.id === d.id);
			if (!current) return;
			if (path !== d.id && currentTabs.current.some((t) => t.id === path))
				throw Error("This file is already open in another tab.");
			const md = model(current);
			if (p.trimWhitespace || p.finalNewline)
				replaceModelText(current, prepareText(md.getValue(), md.getEOL(), p));
			md.pushStackElement();
			const text = md.getValue(undefined, true);
			const version = md.getAlternativeVersionId();
			await writeExclusive(d.id, path, () =>
				io.write(path, text, path === d.id ? current.saved : null),
			);
			if (md.isDisposed()) return;
			const unsaved = version !== md.getAlternativeVersionId();
			if (!unsaved) void drafts.forget(d.id);
			else {
				drafts.track(d.id, () => md.getValue(undefined,true));
				if (path !== d.id) drafts.move(d.id,path);
			}
			if (path === d.id)
				update(d, {
					text,
					saved: text,
					version,
					dirty: unsaved,
				});
			else {
				const latest = md.getValue(undefined, true);
				moveModel(d.id, path);
				update(d, {
					id: path,
					text: latest,
					saved: text,
					version,
					dirty: unsaved,
				});
				activate((id) => (id === d.id ? path : id));
				companion((id) => (id === d.id ? path : id));
			}
			remember(path);
			if (!silent) log("Saved " + base(path), "Success", true);
			if (path !== d.id) {
				if (p.autoSave === "delay" && version !== md.getAlternativeVersionId())
					saves.schedule(path, savePending);
				await refreshCurrent();
			}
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
		if (!chosen) return false;
		await refresh(chosen, []);
		folder(chosen);
		expand([]);
		setGitBranch("");
		log("Workspace opened · " + base(chosen), "Success", true);
		return true;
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
			const text = Editor ? model(doc).getValue() : doc.text;
			const savedPath = await io.relapseAutoexecWrite(name, text);
			log(`Saved ${name} to ${savedPath}`, "Success", true, "Autoexec");
		});
	}, [Editor, doc, fail, log, model, run]);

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
		[doc, p.indent, fail, log, run, set, engine],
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
		zoomReset: () => set({ size: defaults.size }),
		rename: () => doc && rename(doc),
		auto: () => doc && toggleAuto(doc.id),
		sidebar: () => set({ sidebar: !p.sidebar }),
		output: () => set({ output: !p.output }),
		settings: () => openSettings(),
		home: () => show("Home"),
		editor: () => show("Editor"),
		copy,
		clear,
		launch,
		folder: async () => { if (await pick() && page === "Home") show("Editor"); },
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
			if (!doc)
				return log("Open a script tab to execute.", "Warning", true, "Relapse");
			const activeTargets = selectedTargets.filter((s) =>
				relapseClients.some((c) => c.socketPath === s && c.ready),
			);
			const source = Editor ? model(doc).getValue() : doc.text;
			const summary = await io.runtime.execute(
				source,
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
		execute: io.runtime
			? "Execute active script"
			: "Execute unavailable · Desktop app required",
	};

	const go = (key: string) => () => run(commands[key]);

	commands.palette = () =>
		overlay({
			actions: [
				...Object.keys(commands)
					.filter((k) => k !== "palette" && ((page === "Editor" && Editor) || globalCommands.has(k)))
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
			flush();
			drafts.flush();
			if (!win && dirty.current) {
				e.preventDefault();
				e.returnValue = true;
			}
		};
		window.addEventListener("resize", onResize);
		window.addEventListener("beforeunload", unload);
		const stop = win?.onCloseRequested(async (e) => {
			flush();
			if (!dirty.current) return;
			e.preventDefault();
			drafts.flush();
			if (
				await io.confirmAction("Discard all unsaved changes and quit Relapse?")
			) {
				saves.clear();
				await drafts.discardAll();
				await win.destroy();
			}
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
				...old,
				...docs.filter((d) => !old.some((t) => t.id === d.id)),
			]);
			if (
				start.split &&
				(!docs.some((d) => d.id === last) ||
					!docs.some((d) => d.id === restoredSide))
			)
				set({ split: false });
			activate(
				(current) =>
					current ||
					docs.find((d) => d.id === last)?.id ||
					docs.find((d) => d.id === other)?.id ||
					docs[0]?.id ||
					"",
			);
			log(base(root) + " is ready", "Success");
			if (docs.length && !recent.length && load("recent", null) === null)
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
	const flush = useStable(() => {
		if (busy) return;
		let failed = false;
		for (const [k, v] of Object.entries({
			root,
			...savedLayout(
				tabs.map((t) => t.id),
				active,
				other,
				right,
			),
			auto,
			prefs: savedPrefs,
			expanded,
			stars: favorites,
			recent: recent.slice(0, p.limit),
			ratio,
		})) {
			try {
				if (stored.current[k] === v) continue;
				const value = JSON.stringify(v);
				if (localStorage.getItem(k) !== value) localStorage.setItem(k, value);
				stored.current[k] = v;
			} catch {
				failed = true;
			}
		}
		if (failed && !storageError)
			fail(
				"Couldn’t save all workspace settings. Check storage space or use a smaller wallpaper.",
			);
		setStorageError(failed);
		if (stored.current.prefs === savedPrefs) setPersisted(savedPrefs);
	});
	useEffect(() => {
		const id = window.setTimeout(flush, 240);
		return () => clearTimeout(id);
	}, [
		busy,
		tabs,
		active,
		savedPrefs,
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
			if (
				e.isComposing ||
				e.getModifierState("AltGraph") ||
				st.menu ||
				st.quickPop
			)
				return;
			if (
				st.busy ||
				st.modal ||
				(e.target as HTMLElement)?.dataset?.capture === "true"
			)
				return;
			if (
				e.target instanceof HTMLElement &&
				e.target.matches(
					"input:not([type=checkbox],[type=range]),textarea,[contenteditable=true]",
				) &&
				!e.target.closest(".monaco-editor")
			)
				return;
			if (e.key === "Escape") {
				display(false);
				if (st.page !== "Home") show(st.page === "Settings" ? settingsOrigin.current : "Editor");
				return;
			}
			if (combo(e) === "F2" && st.page === "Editor" && st.doc) {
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
				if (st.page !== "Editor" && !globalCommands.has(key))
					return;
				if (!e.repeat) st.go(key)();
			}
		};
		window.addEventListener("keydown", handler, true);
		return () => window.removeEventListener("keydown", handler, true);
	}, []);

	// Debounced Luau diagnostics
	useEffect(() => {
		report((previous) => (previous.length ? [] : previous));
		if (!doc || !Editor) return;
		const md = model(doc);
		if (!p.lint || active.toLowerCase().endsWith(".txt")) {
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
	}, [active, p.lint, p.lintDelay, p.perfMode, engine]);

	useLayoutEffect(() => {
		if (!Editor || busy || splash || page !== "Editor") return;
		document
			.querySelector(".tablist .tab.current")
			?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [active, size, p.scale, p.width, p.sidebar, page, Editor, busy, splash]);

	const scale = p.scale / 100,
		w = size[0] / scale,
		h = size[1] / scale;
	const clamp = (x: number, min: number, maxVal: number) =>
		Math.max(min, Math.min(x, maxVal));
	const width = clamp(p.width, 178, Math.max(200, w - 420)),
		maxHeight = Math.max(
			90,
			h - (p.compactChrome ? 178 : 188) - 20 - 6 * p.lineHeight,
		),
		height = max ? maxHeight : clamp(p.height, 90, maxHeight),
		minRatio = Math.min(
			45,
			Math.max(20, 18000 / (w - (p.sidebar ? width : 0) - 4)),
		);

	const action = (
		key: string,
		Icon: typeof Save,
		text = "",
		disabled = false,
	) => (
		<button
			type="button"
			disabled={disabled}
			aria-pressed={
				key === "sidebar" || key === "split" || key === "output"
					? p[key]
					: undefined
			}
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
	const errors = useMemo(() => issues.filter((i) => i.error).length, [issues]);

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

	function languageLabel(d: Doc) {
		return d.id.toLowerCase().endsWith(".lua")
			? "Lua"
			: d.id.toLowerCase().endsWith(".txt")
				? "Text"
				: "Luau";
	}
	const still = !p.motion || p.reduce || p.perfMode || p.animPreset === "off";
	const tabIds = useMemo(() => tabs.map((tab) => tab.id), [tabs]);
	const selectedPane = useTabMotion(
		active,
		tabIds,
		p.tabMotion,
		still || page !== "Editor" || !Editor || busy || splash,
	);

	function pane(d: Doc, primary: boolean) {
		if (!Editor) return null;
		const selected = d.id === active;
		const cursorRef = primary ? leftCursor : rightCursor;
		const langLabel = languageLabel(d);
		const crumbParts = d.id.startsWith("untitled:")
			? [d.origin || "Drafts"]
			: parent(d.id).split(/[\\/]/).filter(Boolean).slice(-3);

		return (
			<div
				ref={selected ? selectedPane : undefined}
				className={"document grow " + (selected ? "chosen" : "")}
				style={
					primary && side
						? { flex: "0 0 " + clamp(ratio, minRatio, 100 - minRatio) + "%" }
						: undefined
				}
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
					{crumbParts.length > 0 && <ChevronRight />}
					<button
						type="button"
						className="crumbFile"
						title={d.id}
						onClick={() => focus(d.id)}
					>
						<span>{base(d.id)}</span>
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
		<main className={rootClasses} style={styleVars} data-tab-motion={p.tabMotion}>
			<Backdrop p={p} theme={activeTheme} />

			<header className="topbar row" data-tauri-drag-region="">
				<div className="brand row" data-tauri-drag-region="">
					<Mark onClick={() => show("Home")} />
					<b data-tauri-drag-region="">Relapse</b>
				</div>
				<i />
				<nav className="navCluster row" aria-label="Workspace">
					{(
						[
							["Home", House],
							["Editor", CodeXml],
							["Clients", Monitor],
							...(p.plugins.hub ? [["Online", Globe]] : []),
						] as [string, typeof House][]
					).map(([label, Icon]) => (
						<button
							key={label}
							type="button"
							title={label}
							aria-current={page === label ? "page" : undefined}
							className={page === label ? "selected" : ""}
							onClick={() => show(label)}
						>
							<Icon />
							<span>{label}</span>
						</button>
					))}
					<Glider className="navPill" target=".selected" watch={page} />
				</nav>
				<div className="grow" data-tauri-drag-region="" />
				<button
					type="button"
					className="commandMini"
					aria-label={`Command palette · ${p.keys.palette}`}
					title={`Command palette · ${p.keys.palette}`}
					onClick={go("palette")}
				>
					<Search />
					<span>Search files and commands</span>
					<kbd>{p.keys.palette}</kbd>
				</button>
				<div className="grow" data-tauri-drag-region="" />
				<button
					type="button"
					className={quickPop ? "selected" : ""}
					aria-expanded={quickPop}
					aria-haspopup="dialog"
					title="Quick theme, transparency & blur"
					onClick={() => setQuickPop((v) => !v)}
				>
					<Palette />
				</button>
				<button type="button" className={page === "Settings" ? "selected" : ""} title="Settings" aria-current={page === "Settings" ? "page" : undefined} onClick={go("settings")}><Settings2 /></button>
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

			{/* Main Editor Body */}
			<div
				className={"body row grow " + (page === "Editor" ? "here" : "away")}
				inert={page !== "Editor" || splash || busy}
			>
				{/* Keep search, scroll and the creation target when hiding the Explorer. */}
				<aside
					className="sidebar"
					aria-label="Explorer"
					hidden={!p.sidebar}
					style={{ width }}
				>
					<div className="explorerHeading row">
						<b>Explorer</b>
						<button
							type="button"
							className="openFolder"
							title="Open folder"
							onClick={go("folder")}
						>
							<FolderOpen />
						</button>
					</div>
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
					<ResizeGrip
						mode="vertical"
						value={width}
						min={178}
						max={Math.max(200, w - 420)}
						reset={defaults.width}
						scale={scale}
						onChange={(width) => set({ width })}
					/>
				</aside>

				{!Editor || busy || splash ? <div className="empty grow" role="status">
					{loadError ? <><p>Couldn’t load the editor.</p><button type="button" onClick={retry}>Retry</button></> : "Opening editor…"}
				</div> : <article className="workspace grow">
					<div className="subbar row">
						<div className="row tabs grow">
							{action("sidebar", PanelLeft)}
							<i className="tabDivider" />
							<nav
								aria-label="Open scripts"
								className="row grow tablist"
								onDoubleClick={(e) => {
									if (p.doubleClickNewTab && e.target === e.currentTarget)
										add();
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
											aria-current={t === doc ? "true" : undefined}
											aria-label={
												base(t.id) + (t.dirty ? ", unsaved changes" : "")
											}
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
								<Glider
									className="tabLine"
									target=".current"
									watch={`${active}:${tabs.length}`}
								/>
							</nav>
							{action("new", Plus)}
							<i className="tabDivider" />
							{action("split", Columns2)}
							{action("output", PanelBottom)}
						</div>
					</div>

					{doc ? (
						<div className="row panes grow">
							{pane(side && right ? side : doc, true)}
							{side && (
								<>
									<ResizeGrip mode="split" value={clamp(ratio,minRatio,100-minRatio)} min={minRatio} max={100-minRatio} reset={50} scale={scale} onChange={divide} />
									{pane(right ? doc : side, false)}
								</>
							)}
						</div>
					) : (
						<div className="empty grow">
							<Mark size={56} />
							<h2>Relapse</h2>
							<p>Open a file or start a new script.</p>
							<div className="row emptyActions">
								{action("new", FilePlus2, "New script")}
								{action("open", FolderOpen, "Open script")}
								{p.plugins.hub && action("online", Globe, "Online Hub")}
							</div>
						</div>
					)}

					{p.output && (
						<section className="output" style={{ height }}>
							<ResizeGrip mode="horizontal" value={height} min={90} max={maxHeight} reset={defaults.height} scale={scale} onChange={height => { maximize(false); set({height}); }} />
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
									active.toLowerCase().endsWith(".txt") ||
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
							Execute
						</button>
					</div>
				</article>}
			</div>

			{/* Quick Appearance & Glass Popover */}
			{quickPop && (
				<Popup label="Quick appearance" close={() => setQuickPop(false)}>
					<div className="quickPop sheet">
						<div className="row quickHead">
							<b>Quick appearance</b>
							<div className="grow" />
							<button
								type="button"
								onClick={() => {
									setQuickPop(false);
									openSettings();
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
							<span>Surface opacity</span>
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
								onChange={(e) => set({ blur: e.currentTarget.valueAsNumber })}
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
								onChange={(e) => set({ radius: e.currentTarget.valueAsNumber })}
							/>
							<code>{p.radius}px</code>
						</label>
					</div>
				</Popup>
			)}

			{/* Overlay Views */}
			{page === "Settings" && (
				<Settings
					key={settingsSection}
					initialSection={settingsSection}
					backLabel={settingsOrigin.current === "Home" ? "Back to Home" : "Back to editor"}
					p={p}
					saveStatus={
						storageError
							? "Save failed"
							: persisted === savedPrefs
								? "Changes saved"
								: "Saving…"
					}
					set={set}
					folder={root}
					pick={go("folder")}
					reset={() => run(() => pick(demo))}
					clear={() => history([])}
					back={() => show(settingsOrigin.current)}
					notify={(msg, kind) => log(msg, kind || "Info", true, "Settings")}
					onOpenRelapseDir={io.native ? openRelapseDir : undefined}
					restore={() =>
						run(async () => {
							if (
								await io.confirmAction(
									"Reset preferences, folder and shortcuts?",
								)
							) {
								set({
									...defaults,
									customThemes: p.customThemes,
									launch: platformLaunch,
								});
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
				<>
					{" "}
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
					<footer className="clientFoot row">
						<CircleCheck className="readyIcon" /> <span>{base(root)}</span>
						<i />
						<CircleX /> {errors} <TriangleAlert /> {issues.length - errors}
						<div className="grow" />
						{doc && (
							<>
								<span>{base(doc.id)}</span>
								<i />
								Spaces: {p.indent}
								<i /> UTF-8
								<i />
								{languageLabel(doc)}
							</>
						)}
					</footer>
				</>
			)}

			{page === "Home" && (
				<Home
					version={version}
					root={root}
					doc={doc}
					tabCount={tabs.length}
					recent={recentFiles}
					keys={p.keys}
					go={go}
					open={explorer.open}
					recovery={
						<RecoveryList
							copies={copies}
							restore={restoreCopy}
							discard={discardCopy}
						/>
					}
				>
					{p.plugins.hub && action("online", Globe, "Online Hub")}
					{action("launch", Play, "Launch Roblox")}
					<div className="grow" />
					{action("settings", Settings2, "Settings")}
					<button
						type="button"
						title="Keyboard shortcuts"
						onClick={() => openSettings("Shortcuts")}
					>
						<Keyboard />
						<span>Shortcuts</span>
					</button>
				</Home>
			)}

			{/* Rich Tab Context Menu */}
			{menu && (
				<Popup label="Tab actions" menu close={() => context(null)}>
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
				</Popup>
			)}

			<div className="srOnly" role="status">
				{toast}
			</div>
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
