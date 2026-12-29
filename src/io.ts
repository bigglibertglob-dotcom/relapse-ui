import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { confirm as ask } from "@tauri-apps/plugin-dialog";
import {
	type Filter,
	parsePage,
	type ScriptPage,
	type Sort,
	type Source,
	sourceNames,
} from "./scripts";
import { demo, examples, parent, type Issue, warnings } from "./state";

export const native = isTauri();

export const confirmAction = (message: string) =>
	native
		? ask(message, { title: "Relapse", kind: "warning" })
		: Promise.resolve(window.confirm(message));

/** Blurs the windows behind the app. False when the desktop can't. */
export const frost = (on: boolean) =>
	native ? invoke<boolean>("frost", { on }) : Promise.resolve(false);

type Library = Record<string, string | null>;
const starter: Library = {
	...examples,
	"Starter/Client": null,
	"Starter/Server": null,
	"Starter/Shared": null,
};

function readLibrary(): Library {
	const saved = localStorage.getItem("library");
	if (saved === null) return { ...starter };
	const library = JSON.parse(saved);
	if (!library || typeof library !== "object" || Array.isArray(library))
		throw Error("Cannot read the Starter library.");
	return library;
}

// Always merge into the latest stored snapshot, even with two windows open.
async function editLibrary(change: (library: Library) => void) {
	function commit() {
		const library = readLibrary();
		change(library);
		localStorage.setItem("library", JSON.stringify(library));
	}
	if (navigator.locks) await navigator.locks.request("relapse-starter", commit);
	else commit();
}

export const local = (p: string) => p === demo || p.startsWith(demo + "/");

export function choose(kind: string, dir: string, name = "") {
	if (!native) throw Error("Open the Tauri app to use native file dialogs.");
	return invoke<string | null>("choose", {
		kind,
		name,
		dir: local(dir) ? null : dir,
	});
}

export async function list(path: string): Promise<[string, boolean][]> {
	if (!local(path)) return invoke("list", { path });
	const library = readLibrary();
	return Object.keys(library)
		.filter((k) => parent(k) === path)
		.map((k) => [k, library[k] === null]);
}

export async function read(path: string) {
	if (!local(path)) return invoke<string>("read", { path });
	const library = readLibrary();
	if (library[path] == null) throw Error("Missing script");
	return library[path];
}

export async function write(
	path: string,
	text: string,
	previous: string | null,
) {
	if (!local(path)) {
		const maxBytes = 16 * 1024 * 1024;
		if (text.length > maxBytes / 3 && new Blob([text]).size > maxBytes)
			throw Error(
				"Files larger than 16 MiB cannot be reopened. Reduce the file size before saving.",
			);
		return invoke<void>("write", { path, text, previous });
	}
	await editLibrary((library) => {
		if (previous === null && path in library) throw Error("That name is taken");
		if (previous !== null && library[path] !== previous)
			throw Error("The saved script changed. Use Save as to keep your edits.");
		library[path] = text;
	});
}

export async function create(path: string, folder: boolean) {
	if (!local(path)) return invoke<void>("create", { path, folder });
	await editLibrary((library) => {
		if (path in library) throw Error("That name is taken");
		library[path] = folder ? null : "";
	});
}

export async function diagnose(text: string): Promise<Issue[]> {
	const issues = warnings(text);
	if (native) {
		const errors = await invoke<[number, number, string][]>("lint", { text });
		issues.unshift(
			...errors.map(([line, col, message]) => ({
				line,
				col,
				message,
				error: true,
			})),
		);
	}
	return issues;
}

export async function launch(web: boolean) {
	if (native) return invoke<void>("launch", { web });
	if (!web)
		throw Error(
			"Desktop launch needs the Tauri app. Select Browser in General.",
		);
	window.open("https://www.roblox.com/discover", "_blank", "noopener");
}

export interface RelapseClient {
	socketPath: string;
	profile: string;
	pid?: number;
	state: "connecting" | "waiting" | "ready" | "disconnected" | string;
	ready: boolean;
	session: number;
	outputReady: boolean;
	outputState: string;
	placeId?: number;
	universeId?: number;
	jobId?: string;
	placeName?: string;
	username?: string;
	displayName?: string;
	userId?: number;
	avatar?: string;
}

export interface RelapseLogEvent {
	socketPath: string;
	profile: string;
	level: string;
	text: string;
}

export interface ExecuteTargetResult {
	socketPath: string;
	profile: string;
	ok: boolean;
	detail: string;
}

export interface ExecuteReport {
	succeeded: number;
	failed: number;
	results: ExecuteTargetResult[];
}

export interface RelapseConfig {
	defaultProfile: string;
	workspace: string;
	autoexec: string;
	raknetEnabled: boolean;
	launcherPath: string;
	launcherExists: boolean;
}

export interface RelapseConfigPatch {
	defaultProfile?: string;
	workspace?: string;
	autoexec?: string;
	raknetEnabled?: boolean;
}

export interface ProfileAccountCache {
	userId: number;
	username: string;
	displayName: string;
	avatarDataUrl?: string;
}

export interface ProfileRecord {
	name: string;
	dataDir: string;
	configFile: string;
	isDefault: boolean;
	account?: ProfileAccountCache;
}

export interface AutoexecFile {
	name: string;
	path: string;
	size: number;
}

export async function relapseClients(): Promise<RelapseClient[]> {
	if (!native) return [];
	return invoke<RelapseClient[]>("relapse_clients");
}

export async function relapseRefresh(): Promise<RelapseClient[]> {
	if (!native) return [];
	return invoke<RelapseClient[]>("relapse_refresh");
}

export async function relapseExecute(
	source: string,
	name: string,
	targets?: string[],
): Promise<ExecuteReport> {
	if (!native) throw Error("Open the Relapse desktop app to execute scripts.");
	return invoke<ExecuteReport>("relapse_execute", {
		source,
		name,
		targets: targets && targets.length > 0 ? targets : null,
	});
}

export async function relapseSetOutputRedirect(
	enabled: boolean,
): Promise<boolean> {
	if (!native) return enabled;
	return invoke<boolean>("relapse_set_output_redirect", { enabled });
}

export async function relapseConfigGet(
	launcherOverride?: string,
): Promise<RelapseConfig> {
	if (!native) {
		throw Error("Open the Relapse desktop app to read Relapse configuration.");
	}
	return invoke<RelapseConfig>("relapse_config_get", {
		launcherOverride: launcherOverride?.trim() || null,
	});
}

export async function relapseConfigSet(
	patch: RelapseConfigPatch,
	launcherOverride?: string,
): Promise<RelapseConfig> {
	if (!native) {
		throw Error(
			"Open the Relapse desktop app to update Relapse configuration.",
		);
	}
	return invoke<RelapseConfig>("relapse_config_set", {
		patch,
		launcherOverride: launcherOverride?.trim() || null,
	});
}

export async function relapseProfilesList(): Promise<ProfileRecord[]> {
	if (!native) return [];
	return invoke<ProfileRecord[]>("relapse_profiles_list");
}

export async function relapseProfileCreate(
	name: string,
): Promise<ProfileRecord> {
	if (!native) throw Error("Open the Relapse desktop app to manage profiles.");
	return invoke<ProfileRecord>("relapse_profile_create", { name });
}

export async function relapseProfileRename(
	name: string,
	next: string,
): Promise<void> {
	if (!native) throw Error("Open the Relapse desktop app to manage profiles.");
	return invoke<void>("relapse_profile_rename", { name, next });
}

export async function relapseProfileDelete(name: string): Promise<void> {
	if (!native) throw Error("Open the Relapse desktop app to manage profiles.");
	return invoke<void>("relapse_profile_delete", { name });
}

export async function relapseLaunch(
	profile: string,
	placeId?: string,
	jobId?: string,
	launcherOverride?: string,
): Promise<number> {
	if (!native) throw Error("Open the Relapse desktop app to launch profiles.");
	return invoke<number>("relapse_launch", {
		profile,
		placeId: placeId?.trim() || null,
		jobId: jobId?.trim() || null,
		launcherOverride: launcherOverride?.trim() || null,
	});
}

export async function relapseAutoexecList(): Promise<AutoexecFile[]> {
	if (!native) return [];
	return invoke<AutoexecFile[]>("relapse_autoexec_list");
}

export async function relapseAutoexecWrite(
	name: string,
	content: string,
): Promise<string> {
	if (!native) throw Error("Open the Relapse desktop app to edit autoexec.");
	return invoke<string>("relapse_autoexec_write", { name, content });
}

export async function relapseAutoexecRemove(name: string): Promise<void> {
	if (!native) throw Error("Open the Relapse desktop app to edit autoexec.");
	return invoke<void>("relapse_autoexec_remove", { name });
}

export async function relapseGrantDir(
	kind: "workspace" | "autoexec",
): Promise<string> {
	if (!native)
		throw Error("Open the Relapse desktop app to open local folders.");
	return invoke<string>("relapse_grant_dir", { kind });
}

export function onRelapseClients(
	cb: (clients: RelapseClient[]) => void,
): Promise<UnlistenFn> {
	if (!native) return Promise.resolve(() => {});
	return listen<RelapseClient[]>("relapse:clients", (e) => cb(e.payload));
}

export function onRelapseLog(
	cb: (event: RelapseLogEvent) => void,
): Promise<UnlistenFn> {
	if (!native) return Promise.resolve(() => {});
	return listen<RelapseLogEvent>("relapse:log", (e) => cb(e.payload));
}

export function onRelapseConsoleClear(
	cb: (profile: string) => void,
): Promise<UnlistenFn> {
	if (!native) return Promise.resolve(() => {});
	return listen<string>("relapse:console_clear", (e) => cb(e.payload));
}

export interface Runtime {
	clients?: import("./Clients").Client[];
	label: string;
	execute(source: string, file: string, targets?: string[]): Promise<string>;
}

export const runtime: Runtime | null = native
	? {
			label: "Relapse",
			async execute(source: string, file: string, targets?: string[]) {
				const report = await relapseExecute(source, file, targets);
				if (report.failed > 0 && report.succeeded === 0) {
					const firstErr =
						report.results.find((r) => !r.ok)?.detail || "Execution failed.";
					throw Error(firstErr);
				}
				return "Executed successfully";
			},
		}
	: null;

export async function copy(text: string) {
	if (native) return invoke<void>("copy_script", { text });
	return navigator.clipboard.writeText(text);
}

export async function rename(path: string, next: string, previous: string) {
	if (path.startsWith("untitled:")) return;
	if (!local(path))
		return invoke<void>("rename_script", { path, next, previous });
	await editLibrary((library) => {
		if (next in library)
			throw Error("A script or folder already uses that name.");
		if (library[path] !== previous)
			throw Error("The saved script changed. Reopen it before renaming.");
		library[next] = previous;
		delete library[path];
	});
}

// ── Plugin & Background I/O ──────────────────────────────────────────────────

export type GitResult = {
	ok: boolean;
	branch?: string;
	output: string;
};

export async function gitAction(
	dir: string,
	action: string,
	message?: string,
): Promise<GitResult> {
	if (local(dir)) {
		return {
			ok: false,
			output:
				"fatal: not a git repository (Starter is a virtual library). Open a local folder to run Git.",
		};
	}
	if (!native) {
		return {
			ok: false,
			output: "Git requires the native Relapse desktop app.",
		};
	}
	return invoke<GitResult>("git_action", { dir, action, message });
}

export type RepoItem = {
	fullName: string;
	description: string;
	stars: number;
	language: string;
	defaultBranch: string;
	htmlUrl: string;
};

export type RepoFile = {
	path: string;
	size: number;
	rawUrl: string;
};

export async function githubSearch(query: string): Promise<RepoItem[]> {
	if (native) return invoke<RepoItem[]>("github_search", { query });
	const q = query.trim();
	if (!q) return [];
	const full = q.toLowerCase().includes("lua") ? q : `${q} language:Luau`;
	const res = await fetch(
		`https://api.github.com/search/repositories?q=${encodeURIComponent(full)}&sort=stars&per_page=16`,
		{ headers: { Accept: "application/vnd.github+json" } },
	);
	if (!res.ok) throw Error(`GitHub returned ${res.status}.`);
	const json = await res.json();
	return (json.items || []).map(
		(row: {
			full_name: string;
			description?: string;
			stargazers_count?: number;
			language?: string;
			default_branch?: string;
			html_url?: string;
		}) => ({
			fullName: row.full_name,
			description: row.description || "",
			stars: row.stargazers_count || 0,
			language: row.language || "Luau",
			defaultBranch: row.default_branch || "main",
			htmlUrl: row.html_url || "",
		}),
	);
}

export async function githubFiles(
	owner: string,
	repo: string,
	branch: string,
): Promise<RepoFile[]> {
	if (native)
		return invoke<RepoFile[]>("github_files", { owner, repo, branch });
	const res = await fetch(
		`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
		{ headers: { Accept: "application/vnd.github+json" } },
	);
	if (!res.ok) throw Error(`GitHub returned ${res.status}.`);
	const json = await res.json();
	return (json.tree || [])
		.filter(
			(n: { type?: string; path?: string }) =>
				n.type === "blob" && /\.(luau?|txt)$/i.test(n.path || ""),
		)
		.slice(0, 120)
		.map((n: { path: string; size?: number }) => ({
			path: n.path,
			size: n.size || 0,
			rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${n.path}`,
		}));
}

export async function githubRaw(url: string): Promise<string> {
	if (native) return invoke<string>("github_raw", { url });
	if (
		!url.startsWith("https://raw.githubusercontent.com/") &&
		!url.startsWith("https://gist.githubusercontent.com/")
	)
		throw Error(
			"Only raw.githubusercontent.com and gist.githubusercontent.com URLs are supported.",
		);
	const res = await fetch(url);
	if (!res.ok) throw Error(`GitHub returned ${res.status}.`);
	return res.text();
}

/** The sites are only reached through the desktop app; see scripts.rs. */
export async function scriptList(
	source: Source,
	query: string,
	page: number,
	sort: Sort,
	filters: Filter[],
): Promise<ScriptPage> {
	if (!native)
		throw Error(
			`Open the Relapse desktop app to browse ${sourceNames[source]}.`,
		);
	return parsePage(
		source,
		await invoke("script_list", { source, query, page, sort, filters }),
	);
}

export async function scriptText(source: Source, reference: string) {
	if (!native) throw Error("Open the Relapse desktop app to load scripts.");
	return invoke<string>("script_text", { source, reference });
}

export function pickBackground(): Promise<string | null> {
	if (native) return invoke<string | null>("pick_background");
	return new Promise((resolve, reject) => {
		const input = document.createElement("input");
		input.type = "file";
		input.accept = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml";
		input.onchange = () => {
			const file = input.files?.[0];
			if (!file) return resolve(null);
			if (file.size > 12 * 1024 * 1024)
				return reject(Error("Choose an image or GIF under 12 MiB."));
			const reader = new FileReader();
			reader.onload = () =>
				resolve(typeof reader.result === "string" ? reader.result : null);
			reader.onerror = () => reject(Error("Could not read selected image."));
			reader.readAsDataURL(file);
		};
		input.oncancel = () => resolve(null);
		input.click();
	});
}

export const runningLaunchers = () =>
	native ? invoke<string[]>("running_launchers") : Promise.resolve<string[]>([]);

export const stopLaunchers = (profiles: string[]) =>
	invoke<number>("stop_launchers", { profiles });
