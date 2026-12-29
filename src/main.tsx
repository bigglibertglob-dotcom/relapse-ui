import { getCurrentWindow } from "@tauri-apps/api/window";
import {
	ArrowRight,
	ListTree,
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
	PanelRight,
	Pencil,
	Play,
	Plus,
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
import { FilmGrain, LiveScene } from "./LiveScene";
import { Backdrop } from "./Backdrop";
import { Clients } from "./Clients";
import { Console } from "./Console";
import type { Log, SourceLocation } from "./consoleTools";
import {
	delayedSaves,
	prepareText,
	recoveryDraft,
	savedLayout,
} from "./documents";
import { useEditorModule } from "./useEditorModule";
import { Explorer } from "./Explorer";
import { AccountPicker } from "./AccountPicker";
import { Home } from "./Home";
import * as io from "./io";
import { Mark } from "./Mark";
import {
	detectScrollbars,
	Glider,
	guardSelection,
	useStable,
	useTabMotion,
} from "./Motion";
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
	glassState,
	type Issue,
	initial,
	join,
	load,
	migratePrefs,
	parent,
	type Prefs,
	ranges,
	transparency,
	valid,
} from "./state";
import "./style.css";
import "./motion.css";
import "./workspace.css";
import "./beta.css";
import "./editorTools.css";
import "./layout.css";
import { GlassModes, ThemePicker } from "./ThemePicker";
import {
	allThemes,
	seasonalThemeId,
	surface,
	themeFor,
	themeSections,
} from "./themes";

const version = "v1.0.0 · BETA";
const menus: Record<string, string[]> = {
	File: ["new", "open", "folder", "save", "as", "rename", "close"],
	Edit: [
		"find",
		"replace",
		"gotoLine",
		"symbols",
		"copyLocation",
		"copy",
		"comment",
		"duplicateLine",
		"moveUp",
		"moveDown",
		"sortLines",
		"trimLines",
		"format",
		"wrap",
	],
	View: [
		"palette",
		"editor",
		"home",
		"sidebar",
		"output",
		"split",
		"map",
		"themes",
		"settings",
	],
	Run: ["accounts", "launch", "clients", "execute"],
	Help: ["shortcuts", "appearance"],
};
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
const globalCommands = new Set([
	"accounts",
	"sidebar",
	"output",
	"palette",
	"home",
	"editor",
	"settings",
	"online",
	"clients",
	"new",
	"open",
	"folder",
	"themes",
	"shortcuts",
	"appearance",
	"launch",
]);

function App() {
	const [savedPrefs, prefs] = useState<Prefs>(start),
		[seasonalOverride, setSeasonalOverride] = useState(
			!!(start.autoHoliday && seasonal.holiday),
		),
		[page, show] = useState(start.showHome ? "Home" : "Editor"),
		[onlineTab, setOnlineTab] = useState<"library" | "github" | "snippets">(
			"library",
		),
		[busy, loading] = useState(true),
		[splash, display] = useState(start.splash);
	const { engine, loadError, retry } = useEditorModule(
		page === "Editor" || page === "Home",
	);
	const {
		Editor,
		model,
		moveModel,
		dispose,
		replaceModelText,
		markers,
		insertEditorText,
	} = engine;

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
	const [titleMenu, setTitleMenu] = useState<{
		name: string;
		left: number;
	} | null>(null);
	const [accountOpen, setAccountOpen] = useState(false);
	const [accountNames, setAccountNames] = useState<string[]>([]);
	const [quickPop, setQuickPop] = useState(false);
	const [settingsSection, setSettingsSection] = useState("Themes");
	const settingsOrigin = useRef("Home");
	function openSettings(section = "Themes") {
		if (page !== "Settings")
			settingsOrigin.current = page === "Home" ? "Home" : "Editor";
		setSettingsSection(section);
		show("Settings");
	}
	const [gitBranch, setGitBranch] = useState("");
	const [relapseClients, setRelapseClients] = useState<io.RelapseClient[]>([]);
	const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
	const executedSessions = useRef<Set<string>>(new Set());
	const autoRef = useRef(auto);
	autoRef.current = auto;

	const nextLogId = useRef(0);
	const [destination, navigate] = useState<SourceLocation | null>(null);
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

	const { desktop: seeThrough, mode, nativeFrost, wallpaper } = glassState(p);
	const quickBlur = wallpaper ? "bgBlur" : "blur";
	const [desktopBlurAvailable, setDesktopBlurAvailable] = useState<
		boolean | null
	>(null);
	const still = !p.motion || p.reduce || p.perfMode || p.animPreset === "off";
	const scene =
		!still && p.liveEffects && p.liveStrength > 0
			? activeTheme.scene
			: undefined;
	const hasBackdrop = !!scene || mode !== "solid";

	// The window itself is clear, so the page paints its own solid backing
	useLayoutEffect(() => {
		document.documentElement.style.background = document.body.style.background =
			seeThrough ? "transparent" : activeTheme.bg;
	}, [seeThrough, activeTheme]);

	useEffect(() => {
		let active = true;
		function syncFrost() {
			io.frost(nativeFrost).then(
				(available) => {
					if (active) setDesktopBlurAvailable(nativeFrost ? available : null);
				},
				() => {
					if (active) setDesktopBlurAvailable(false);
				},
			);
		}
		syncFrost();
		// GTK can replace the Wayland surface when restoring the window.
		if (nativeFrost) window.addEventListener("focus", syncFrost);
		return () => {
			active = false;
			window.removeEventListener("focus", syncFrost);
		};
	}, [nativeFrost]);

	const set = useCallback((patch: Partial<Prefs>) => {
		if (patch.theme || patch.accent || patch.autoHoliday === false)
			setSeasonalOverride(false);
		prefs((old) => ({ ...old, ...patch }));
	}, []);

	const log = useCallback(
		(msg: string, kind = "Info", popup = false, source = "Workspace") => {
			const entry = { id: ++nextLogId.current, time: now(), msg, kind, source };
			append((old) => [...old.slice(-299), entry]);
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
	const { drafts, copies, dismiss } = useRecovery(fail);
	function restoreCopy(copy: Recovery) {
		const recovered = recoveryDraft(
			base(copy.path),
			copy.text,
			currentTabs.current.map((t) => t.id),
		);
		drafts.track(recovered.id, () => recovered.text, copy.key);
		setTabs((old) => [...old, recovered]);
		dismiss(copy.key);
		focus(recovered.id);
	}
	function discardCopy(copy: Recovery) {
		run(async () => {
			if (
				!(await io.confirmAction(
					`Discard the recovery copy of ${base(copy.path)}?`,
				))
			)
				return;
			await workspaceStore.remove("drafts", copy.key);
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
		if (copyDoc.dirty) drafts.track(copyDoc.id, () => text);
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
		if (
			!busy &&
			!splash &&
			page === "Home" &&
			!modal &&
			!document.activeElement?.closest("main")
		) {
			document
				.querySelector<HTMLButtonElement>(".startPage .startColumns button")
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
		if (isDirty) drafts.track(d.id, () => md.getValue(undefined, true));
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
				drafts.track(d.id, () => md.getValue(undefined, true));
				if (path !== d.id) drafts.move(d.id, path);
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

	function toggleTarget(socketPath: string) {
		const pins = accountNames.length
			? relapseClients
					.filter((c) => accountNames.includes(c.profile))
					.map((c) => c.socketPath)
			: selectedTargets;
		setAccountNames([]);
		setSelectedTargets(
			pins.includes(socketPath)
				? pins.filter((s) => s !== socketPath)
				: [...pins, socketPath],
		);
	}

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

	function editorAction(id: string) {
		const ed = focused.current;
		if (!doc || !ed || ed.getModel() !== model(doc)) return;
		ed.focus();
		return ed.getAction("editor.action." + id)?.run();
	}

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
		accounts: () => {
			if (page !== "Home" && page !== "Editor") show("Editor");
			setAccountOpen(true);
		},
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
		themes: () => setQuickPop(true),
		shortcuts: () => openSettings("Shortcuts"),
		appearance: () => openSettings("Appearance"),
		home: () => show("Home"),
		editor: () => show("Editor"),
		copy,
		clear,
		launch,
		folder: async () => {
			if ((await pick()) && page === "Home") show("Editor");
		},
		wrap: () => set({ wrap: !p.wrap }),
		map: () => set({ map: !p.map }),
		problems: () => {
			show("Editor");
			select("Problems");
			set({ output: true });
		},
		gotoLine: () => editorAction("gotoLine"),
		symbols: () => editorAction("quickOutline"),
		copyLocation: async () => {
			const ed = focused.current;
			if (!doc || !ed || ed.getModel() !== model(doc)) return;
			const pos = ed.getPosition();
			if (!pos) return;
			const location = `${doc.id}:${pos.lineNumber}:${pos.column}`;
			await io.copy(location);
			log("Copied " + location, "Success", true, "Editor");
		},
		comment: () => editorAction("commentLine"),
		duplicateLine: () => editorAction("copyLinesDownAction"),
		moveUp: () => editorAction("moveLinesUpAction"),
		moveDown: () => editorAction("moveLinesDownAction"),
		sortLines: () => editorAction("sortLinesAscending"),
		trimLines: () => editorAction("trimTrailingWhitespace"),
		find: () => focused.current?.getAction("actions.find")?.run(),
		replace: () =>
			focused.current?.getAction("editor.action.startFindReplaceAction")?.run(),
		execute: async () => {
			if (!io.runtime) return log(unavailable, "Warning", true, "Relapse");
			if (!doc)
				return log("Open a script tab to execute.", "Warning", true, "Relapse");
			const activeTargets = relapseClients
				.filter(
					(c) =>
						c.ready &&
						(accountNames.length
							? accountNames.includes(c.profile)
							: selectedTargets.includes(c.socketPath)),
				)
				.map((c) => c.socketPath);
			if (
				(accountNames.length || selectedTargets.length) &&
				!activeTargets.length
			)
				return log("No selected account is ready.", "Warning", true, "Relapse");
			const source = Editor ? model(doc).getValue() : doc.text;
			const report = await io.relapseExecute(
				source,
				base(doc.id),
				activeTargets.length > 0 ? activeTargets : undefined,
			);
			for (const res of report.results) {
				if (!res.ok) {
					log(
						res.detail || "Execution failed.",
						"Error",
						report.succeeded === 0,
						res.profile || "Relapse",
					);
				}
			}
			if (report.succeeded > 0) {
				log("Executed successfully", "Success", true, "Relapse");
			}
		},
	};

	const names: Record<string, string> = {
		...labels,
		themes: "Quick appearance",
		accounts: "Select accounts",
		shortcuts: "Keyboard shortcuts",
		appearance: "Appearance settings",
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
		gotoLine: "Go to line or column",
		symbols: "Go to symbol",
		copyLocation: "Copy file location",
		comment: "Toggle line comment",
		duplicateLine: "Duplicate line",
		moveUp: "Move line up",
		moveDown: "Move line down",
		sortLines: "Sort selected lines",
		trimLines: "Trim trailing whitespace",
		find: "Find",
		replace: "Replace",
		execute: io.runtime
			? "Execute active script"
			: "Execute unavailable · Desktop app required",
	};

	const hints: Record<string, string> = {
		gotoLine: "Ctrl+G",
		symbols: "Ctrl+Alt+O",
		comment: "Ctrl+/",
		moveUp: "Alt+↑",
		moveDown: "Alt+↓",
		find: "Ctrl+F",
		replace: "Ctrl+H",
		...p.keys,
	};
	const go = (key: string) => () => run(commands[key]);

	commands.palette = () =>
		overlay({
			actions: [
				...Object.keys(commands)
					.filter(
						(k) =>
							k !== "palette" &&
							(k !== "symbols" ||
								(doc && !doc.id.toLowerCase().endsWith(".txt"))) &&
							((page === "Editor" && Editor) || globalCommands.has(k)),
					)
					.map((k) => ({ name: names[k] || k, hint: hints[k], run: go(k) })),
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
				...themeSections(allThemes(p.customThemes)).flatMap((group) =>
					group.themes.map((t) => ({
						name: "Theme · " + t.name,
						hint: group.title,
						run: () => set({ theme: t.id, accent: t.accent }),
					})),
				),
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
				document.querySelector("dialog[open]") ||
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
					"input:not([type=checkbox],[type=range]),textarea,select,[contenteditable=true]",
				) &&
				!e.target.closest(".monaco-editor")
			)
				return;
			if (e.key === "Escape") {
				display(false);
				if (st.page !== "Home")
					show(st.page === "Settings" ? settingsOrigin.current : "Editor");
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
				if (st.page !== "Editor" && !globalCommands.has(key)) return;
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
	}, [
		active,
		size,
		p.scale,
		p.width,
		p.tabWidth,
		p.sidebar,
		page,
		Editor,
		busy,
		splash,
	]);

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
					live: !!scene,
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
				"--tab-width": p.tabWidth + "px",
				zoom: scale,
				height: h,
				width: w,
			}) as React.CSSProperties,
		[activeTheme, p, hasBackdrop, scene, scale, h, w],
	);

	function languageLabel(d: Doc) {
		return d.id.toLowerCase().endsWith(".lua")
			? "Lua"
			: d.id.toLowerCase().endsWith(".txt")
				? "Text"
				: "Luau";
	}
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
					{selected && langLabel !== "Text" && (
						<button
							type="button"
							className="paneClose"
							title="Go to symbol · Ctrl+Alt+O"
							aria-label="Go to symbol"
							onClick={go("symbols")}
						>
							<ListTree />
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
					selected={selected && page === "Editor"}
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
				<div className="paneFoot row" hidden={!p.statusBar}>
					{selected && (
						<button
							type="button"
							className="statusIssues"
							onClick={go("problems")}
							title="Show problems"
						>
							<CircleX /> {errors} <TriangleAlert /> {issues.length - errors}
						</button>
					)}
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

	// Wait until both split panes have attached their new Monaco models.
	useEffect(() => {
		if (!destination) return;
		const ed = focused.current;
		if (
			doc &&
			destination.id === doc.id &&
			ed &&
			ed.getModel() === model(doc)
		) {
			const pos = model(doc).validatePosition({
				lineNumber: destination.line,
				column: destination.col,
			});
			ed.setPosition(pos);
			ed.revealPositionInCenter(pos);
			ed.focus();
		}
		navigate(null);
	}, [destination, doc, model]);

	const terminal = {
		openLocation: useStable((location: SourceLocation) => {
			if (!tabs.some((t) => t.id === location.id)) return;
			focus(location.id);
			navigate(location);
		}),
		exportText: useStable((text: string) =>
			run(async () => {
				const name =
					"Relapse-" +
					view +
					"-" +
					new Date().toISOString().slice(0, 19).replaceAll(":", "-") +
					".txt";
				if (!io.native) {
					const link = document.createElement("a");
					link.href = URL.createObjectURL(
						new Blob([text], { type: "text/plain;charset=utf-8" }),
					);
					link.download = name;
					link.click();
					window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
					return;
				}
				const path = await io.choose("exportLog", root, name);
				if (!path) return;
				if (!path.toLowerCase().endsWith(".txt"))
					throw Error("Choose a .txt file for the console export.");
				if (currentTabs.current.some((t) => t.id === path))
					throw Error("Choose a file that isn’t open in the editor.");
				await writeExclusive(path, path, () => io.write(path, text, null));
				notify("Messages saved to " + base(path));
				clearTimeout(timer.current);
				timer.current = window.setTimeout(() => notify(""), 2700);
			}),
		),
		jump: useStable((item: Issue) => {
			if (!doc) return;
			focus(doc.id);
			navigate({
				id: doc.id,
				line: item.line,
				col: item.col,
				label: base(doc.id),
			});
		}),
		copy: useStable((text: string) => {
			run(async () => {
				await io.copy(text);
				notify("Messages copied");
				clearTimeout(timer.current);
				timer.current = window.setTimeout(() => notify(""), 1500);
			});
		}),
		clear: useStable((entries: Log[]) => {
			const remove = new Set(entries);
			append((old) => old.filter((entry) => !remove.has(entry)));
		}),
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
		<main
			className={rootClasses}
			style={styleVars}
			data-tab-motion={p.tabMotion}
			data-sidebar={p.sidebarSide}
			data-close={p.tabClose}
		>
			<Backdrop p={p} theme={activeTheme} />
			{scene && (
				<LiveScene key={scene} scene={scene} strength={p.liveStrength} />
			)}
			{p.filmGrain && p.grainStrength > 0 && (
				<FilmGrain strength={p.grainStrength} />
			)}

			<header className="topbar row" data-tauri-drag-region="">
				<div className="brand row" data-tauri-drag-region="">
					<Mark size={22} onClick={() => show("Home")} />
					<b data-tauri-drag-region="">
						RELAPSE{" "}
						<span className="betaBadge" data-tauri-drag-region="">
							BETA UI
						</span>
					</b>
				</div>
				{p.menuBar && page === "Editor" && (
					<nav className="titleMenus row" aria-label="Main menu">
						{(w < 890 ? ["Menu"] : Object.keys(menus)).map((name) => (
							<button
								key={name}
								type="button"
								aria-expanded={titleMenu?.name === name}
								aria-haspopup="dialog"
								onClick={(e) =>
									setTitleMenu({
										name,
										left: e.currentTarget.getBoundingClientRect().left / scale,
									})
								}
							>
								{name}
							</button>
						))}
					</nav>
				)}
				<div className="grow" data-tauri-drag-region="" />
				{action("palette", Search)}
				{action("clients", Monitor)}
				{p.plugins.hub && action("online", Globe)}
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
				<button
					type="button"
					className={page === "Settings" ? "selected" : ""}
					title="Settings"
					aria-current={page === "Settings" ? "page" : undefined}
					onClick={go("settings")}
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

			{titleMenu && (
				<Popup label={titleMenu.name} menu close={() => setTitleMenu(null)}>
					<div
						className="tabMenu sheet titleDropdown scroll"
						style={{ left: titleMenu.left }}
					>
						{(
							menus[titleMenu.name] ?? [...new Set(Object.values(menus).flat())]
						).map((key) => (
							<button
								key={key}
								type="button"
								disabled={
									busy ||
									(key === "symbols" &&
										doc?.id.toLowerCase().endsWith(".txt")) ||
									(!globalCommands.has(key) &&
										(page !== "Editor" ||
											!Editor ||
											(!doc &&
												!["sidebar", "output", "split", "map", "wrap"].includes(
													key,
												))))
								}
								onClick={() => {
									setTitleMenu(null);
									go(key)();
								}}
							>
								<span>{names[key]}</span>
								<kbd>{hints[key]}</kbd>
							</button>
						))}
					</div>
				</Popup>
			)}
			{(page === "Editor" || page === "Home") && (
				<div className="subbar workspace row" inert={busy || splash}>
					<nav className="navCluster row" aria-label="Workspace">
						{(
							[
								["Home", House],
								["Editor", CodeXml],
							] as const
						).map(([label, Icon]) => (
							<button
								type="button"
								key={label}
								className={page === label ? "selected" : ""}
								aria-current={page === label ? "page" : undefined}
								onClick={() => show(label)}
							>
								<Icon />
								{label}
							</button>
						))}
					</nav>
					<div className="row tabs grow">
						<nav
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
										(page !== "Editor"
											? ""
											: t === doc
												? "current"
												: t === side
													? "beside"
													: "")
									}
								>
									<button
										type="button"
										title={t.id}
										aria-current={
											page === "Editor" && t === doc ? "true" : undefined
										}
										aria-label={
											base(t.id) + (t.dirty ? ", unsaved changes" : "")
										}
										onClick={() => focus(t.id)}
									>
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
								watch={`${page}:${active}:${tabs.length}`}
							/>
						</nav>
						{action(
							"sidebar",
							p.sidebarSide === "left" ? PanelLeft : PanelRight,
						)}
						<i className="tabDivider" />
						{page === "Editor" && action("split", Columns2)}
						{action("output", PanelBottom)}
					</div>
				</div>
			)}
			{/* Main Editor Body */}
			<div
				className={
					"body row grow " +
					(page === "Editor" || page === "Home" ? "here" : "away")
				}
				inert={(page !== "Editor" && page !== "Home") || splash || busy}
			>
				{/* Keep search, scroll and the creation target when hiding the Explorer. */}
				<aside
					className="sidebar"
					aria-label="Explorer"
					hidden={!p.sidebar}
					style={{ width }}
				>
					<Explorer
						{...explorer}
						pickFolder={go("folder")}
						auto={auto}
						key={root}
						root={root}
						items={items}
						expanded={expanded}
						active={page === "Editor" ? active : ""}
						favorites={favorites}
						recent={recentFiles}
						plugins={p.plugins}
						gitBranch={gitBranch}
						openOnline={openOnline}
						onOpenRelapseDir={io.native ? openRelapseDir : undefined}
						onSyncAutoexec={io.native ? syncActiveToAutoexec : undefined}
						relapseConnected={relapseClients.some((c) => c.ready)}
					/>

					<ResizeGrip
						mode="vertical"
						reverse={p.sidebarSide === "right"}
						value={width}
						min={178}
						max={Math.max(200, w - 420)}
						reset={defaults.width}
						scale={scale}
						onChange={(width) => set({ width })}
					/>
				</aside>

				{!Editor || busy || splash ? (
					<div className="empty grow" role="status">
						{loadError ? (
							<>
								<p>Couldn’t load the editor.</p>
								<button type="button" onClick={retry}>
									Retry
								</button>
							</>
						) : (
							"Opening editor…"
						)}
					</div>
				) : (
					<article className="workspace grow">
						{page === "Home" && (
							<Home
								recent={recentFiles}
								keys={p.keys}
								go={go}
								open={explorer.open}
								showHome={p.showHome}
								setShowHome={(showHome) => set({ showHome })}
								recovery={
									<RecoveryList
										copies={copies}
										restore={restoreCopy}
										discard={discardCopy}
									/>
								}
							/>
						)}
						<div
							className="editorArea grow"
							hidden={page !== "Editor"}
							inert={page !== "Editor"}
						>
							{doc ? (
								<div className="row panes grow">
									{pane(side && right ? side : doc, true)}
									{side && (
										<>
											<ResizeGrip
												mode="split"
												value={clamp(ratio, minRatio, 100 - minRatio)}
												min={minRatio}
												max={100 - minRatio}
												reset={50}
												scale={scale}
												onChange={divide}
											/>
											{pane(right ? doc : side, false)}
										</>
									)}
								</div>
							) : (
								<div className="empty grow">
									<Mark size={56} />
									<h2>Relapse BETA UI</h2>
									{p.shortcutHints ? (
										<div className="shortcutHints">
											{["new", "open", "palette", "settings"].map((key) => (
												<button type="button" key={key} onClick={go(key)}>
													{names[key]}
													<kbd>{hints[key]}</kbd>
												</button>
											))}
										</div>
									) : (
										<p>Open a file or start a new script.</p>
									)}
									{!p.shortcutHints && (
										<div className="row emptyActions">
											{action("new", FilePlus2, "New script")}
											{action("open", FolderOpen, "Open script")}
											{p.plugins.hub && action("online", Globe, "Online Hub")}
										</div>
									)}
								</div>
							)}
						</div>
						{p.output && (
							<section className="output" style={{ height }}>
								<ResizeGrip
									mode="horizontal"
									value={height}
									min={90}
									max={maxHeight}
									reset={defaults.height}
									scale={scale}
									onChange={(height) => {
										maximize(false);
										set({ height });
									}}
								/>
								<Console
									{...terminal}
									logs={logs}
									tabIds={tabIds}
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

						<div
							className={
								"row actions" + (page !== "Editor" ? " noActions" : "")
							}
						>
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
							<AccountPicker
								open={accountOpen}
								setOpen={setAccountOpen}
								launcher={p.launcherPath}
								clients={relapseClients}
								selected={accountNames}
								pinned={selectedTargets}
								select={(names) => {
									setAccountNames(names);
									setSelectedTargets([]);
								}}
								manage={() => show("Clients")}
								notify={(msg, kind) => log(msg, kind, false, "Accounts")}
								editor={page === "Editor"}
							/>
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
					</article>
				)}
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
						<ThemePicker p={p} set={set} quick />
						<GlassModes
							p={p}
							set={set}
							desktopBlurAvailable={desktopBlurAvailable}
							quick
						/>
						{activeTheme.scene && p.liveEffects && !still && (
							<label className="quickSlider row">
								<span>Scene intensity</span>
								<input
									type="range"
									min={0}
									max={100}
									value={p.liveStrength}
									onChange={(e) =>
										set({ liveStrength: e.currentTarget.valueAsNumber })
									}
								/>
								<code>{p.liveStrength}%</code>
							</label>
						)}
						<label className="quickSlider row">
							<span>Window opacity</span>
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
							<span>{wallpaper ? "Wallpaper blur" : "Menu blur"}</span>
							<input
								type="range"
								min={0}
								max={ranges[quickBlur]?.[1]}
								disabled={
									p.perfMode ||
									(wallpaper ? p.surfaceOpacity : p.opacity) === 100
								}
								value={p[quickBlur]}
								onChange={(e) =>
									set({ [quickBlur]: e.currentTarget.valueAsNumber })
								}
							/>
							<code>{p[quickBlur]}px</code>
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
					desktopBlurAvailable={desktopBlurAvailable}
					backLabel={
						settingsOrigin.current === "Home"
							? "Back to Home"
							: "Back to editor"
					}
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
						selectedTargets={
							accountNames.length
								? relapseClients
										.filter((c) => accountNames.includes(c.profile))
										.map((c) => c.socketPath)
								: selectedTargets
						}
						onToggleTarget={toggleTarget}
						onClearTargets={() => {
							setSelectedTargets([]);
							setAccountNames([]);
						}}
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
						<h1>Relapse BETA UI</h1>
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
