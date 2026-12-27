import {
	ArrowLeft,
	BookOpen,
	Code2,
	Copy,
	Download,
	ExternalLink,
	FileCode2,
	GitBranch,
	Globe,
	Plus,
	Search,
	Sparkles,
	Star,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import * as io from "./io";
import { ScriptHub } from "./ScriptHub";
import {
	onlineScripts,
	robloxSnippets,
	toRawGithubUrl,
} from "./plugins";
import type { Source } from "./scripts";

type Props = {
	back: () => void;
	openCode: (filename: string, code: string, origin: string) => void;
	insertCode: (code: string) => void;
	copy: (code: string) => void;
	notify: (msg: string, kind?: string) => void;
	initialTab?: "library" | "github" | "snippets";
};

const CATEGORIES = ["All", "Systems", "UI & Camera", "Networking", "Utilities"];

export const Online = memo(function Online({
	back,
	openCode,
	insertCode,
	copy,
	notify,
	initialTab = "library",
}: Props) {
	const [tab, setTab] = useState<"library" | "github" | "snippets">(initialTab);
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("All");
	const [source, setSource] = useState<Source | "builtin">("scriptblox");

	// GitHub explorer state
	const [ghQuery, setGhQuery] = useState("roblox luau");
	const [ghUrl, setGhUrl] = useState("");
	const [repos, setRepos] = useState<io.RepoItem[]>([]);
	const [selectedRepo, setSelectedRepo] = useState<io.RepoItem | null>(null);
	const [repoFiles, setRepoFiles] = useState<io.RepoFile[]>([]);
	const [busy, setBusy] = useState(false);

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return onlineScripts.filter((s) => {
			if (category !== "All" && s.category !== category) return false;
			if (!q) return true;
			return (
				s.title.toLowerCase().includes(q) ||
				s.summary.toLowerCase().includes(q) ||
				s.tags.some((t) => t.toLowerCase().includes(q))
			);
		});
	}, [query, category]);

	async function runGithubSearch(term = ghQuery) {
		if (!term.trim()) return;
		setBusy(true);
		setSelectedRepo(null);
		setRepoFiles([]);
		try {
			const list = await io.githubSearch(term);
			setRepos(list);
			if (!list.length) notify("No GitHub repositories matched that query.", "Info");
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		} finally {
			setBusy(false);
		}
	}

	async function inspectRepo(repo: io.RepoItem) {
		const [owner, name] = repo.fullName.split("/");
		if (!owner || !name) return;
		setSelectedRepo(repo);
		setBusy(true);
		try {
			const files = await io.githubFiles(owner, name, repo.defaultBranch);
			setRepoFiles(files);
			if (!files.length)
				notify("No .luau, .lua, or .txt files found in this repo.", "Info");
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		} finally {
			setBusy(false);
		}
	}

	async function pullRaw(url: string, label?: string) {
		setBusy(true);
		try {
			const rawUrl = toRawGithubUrl(url);
			const text = await io.githubRaw(rawUrl);
			const name = label || rawUrl.split("/").at(-1) || "github-script.luau";
			openCode(name, text, "GitHub");
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="home scroll onlineView">
			<section className="onlineShell">
				<div className="row onlineTop">
					<button type="button" className="return" onClick={back}>
						<ArrowLeft />
						Back to editor
					</button>
					<div className="grow" />
					<div className="segmented row">
						<button
							type="button"
							className={tab === "library" ? "selected" : ""}
							onClick={() => setTab("library")}
						>
							<BookOpen />
							Script Library
						</button>
						<button
							type="button"
							className={tab === "github" ? "selected" : ""}
							onClick={() => setTab("github")}
						>
							<GitBranch />
							GitHub Explorer
						</button>
						<button
							type="button"
							className={tab === "snippets" ? "selected" : ""}
							onClick={() => setTab("snippets")}
						>
							<Sparkles />
							Snippets
						</button>
					</div>
				</div>

				<div className="onlineHeader">
					<h2>
						{tab === "library"
							? "Online Script Library"
							: tab === "github"
								? "GitHub Luau Explorer"
								: "Luau Snippets & Templates"}
					</h2>
					<p>
						{tab === "library"
							? "Browse scripts from ScriptBlox and Rscripts, or use the modules that come with Relapse."
							: tab === "github"
								? "Search public GitHub Luau repositories, browse files, or import any raw GitHub/Gist script."
								: "Insert common Roblox service blocks, strict headers, and module patterns into the active script."}
					</p>
				</div>

				{tab === "library" && (
					<div className="row pillRow hubSources">
						{(
							[
								["scriptblox", "ScriptBlox"],
								["rscripts", "Rscripts"],
								["builtin", "Relapse modules"],
							] as const
						).map(([id, label]) => (
							<button
								key={id}
								type="button"
								aria-pressed={source === id}
								className={source === id ? "selected" : ""}
								onClick={() => setSource(id)}
							>
								{label}
							</button>
						))}
					</div>
				)}

				{tab === "library" && source !== "builtin" && (
					<ScriptHub
						key={source}
						source={source}
						openCode={openCode}
						insertCode={insertCode}
						copy={copy}
						notify={notify}
					/>
				)}

				{tab === "library" && source === "builtin" && (
					<>
						<div className="row onlineFilters">
							<label className="input grow">
								<Search />
								<input
									value={query}
									onChange={(e) => setQuery(e.target.value)}
									placeholder="Search Luau scripts, modules, or tags…"
								/>
							</label>
							<div className="row pillRow">
								{CATEGORIES.map((c) => (
									<button
										key={c}
										type="button"
										className={category === c ? "selected" : ""}
										onClick={() => setCategory(c)}
									>
										{c}
									</button>
								))}
							</div>
						</div>

						<div className="cardGrid">
							{filtered.map((script) => (
								<div key={script.id} className="scriptCard">
									<div className="row cardHead">
										<FileCode2 className="accentIcon" />
										<div className="grow">
											<b>{script.title}</b>
											<small>
												{script.filename} · {script.category}
											</small>
										</div>
									</div>
									<p>{script.summary}</p>
									<div className="row tagRow">
										{script.tags.map((tag) => (
											<span key={tag} className="tag">
												{tag}
											</span>
										))}
									</div>
									<div className="row cardActions">
										<button
											type="button"
											className="primary"
											onClick={() =>
												openCode(script.filename, script.code, "Online Hub")
											}
										>
											<Code2 />
											Open in tab
										</button>
										<button
											type="button"
											onClick={() => insertCode(script.code)}
										>
											<Plus />
											Insert
										</button>
										<button
											type="button"
											title="Copy script"
											onClick={() => copy(script.code)}
										>
											<Copy />
										</button>
									</div>
								</div>
							))}
						</div>
					</>
				)}

				{tab === "github" && (
					<div className="githubPanel">
						<div className="row ghImportRow">
							<label className="input grow">
								<Globe />
								<input
									value={ghUrl}
									onChange={(e) => setGhUrl(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter" && ghUrl.trim()) pullRaw(ghUrl);
									}}
									placeholder="Paste a github.com/.../blob/... or raw.githubusercontent.com URL…"
								/>
							</label>
							<button
								type="button"
								className="primary"
								disabled={busy || !ghUrl.trim()}
								onClick={() => pullRaw(ghUrl)}
							>
								<Download />
								Import script
							</button>
						</div>

						<div className="row ghImportRow">
							<label className="input grow">
								<Search />
								<input
									value={ghQuery}
									onChange={(e) => setGhQuery(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter") runGithubSearch();
									}}
									placeholder="Search public GitHub Luau repositories…"
								/>
							</label>
							<button
								type="button"
								disabled={busy}
								onClick={() => runGithubSearch()}
							>
								<Search />
								{busy ? "Searching…" : "Search GitHub"}
							</button>
						</div>

						<div className="row pillRow quickChips">
							{[
								"roblox luau",
								"ProfileStore",
								"Fusion roblox",
								"Janitor luau",
								"React Lua roblox",
							].map((term) => (
								<button
									key={term}
									type="button"
									onClick={() => {
										setGhQuery(term);
										runGithubSearch(term);
									}}
								>
									{term}
								</button>
							))}
						</div>

						{selectedRepo ? (
							<div className="repoBrowser">
								<div className="row repoHead">
									<button
										type="button"
										onClick={() => {
											setSelectedRepo(null);
											setRepoFiles([]);
										}}
									>
										<ArrowLeft />
										All results
									</button>
									<b className="grow">{selectedRepo.fullName}</b>
									<small>{repoFiles.length} script files</small>
								</div>
								<div className="repoFileList">
									{repoFiles.map((file) => (
										<div key={file.path} className="row repoFileRow">
											<FileCode2 />
											<span className="grow">{file.path}</span>
											<small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
											<button
												type="button"
												disabled={busy}
												onClick={() =>
													pullRaw(
														file.rawUrl,
														file.path.split("/").at(-1) || "script.luau",
													)
												}
											>
												<Download />
												Open
											</button>
										</div>
									))}
									{!busy && !repoFiles.length && (
										<p className="mutedEmpty">
											No .luau, .lua, or .txt files found in the default branch.
										</p>
									)}
								</div>
							</div>
						) : (
							<div className="cardGrid">
								{repos.map((repo) => (
									<div key={repo.fullName} className="scriptCard">
										<div className="row cardHead">
											<GitBranch className="accentIcon" />
											<div className="grow">
												<b>{repo.fullName}</b>
												<small>
													{repo.language} · branch {repo.defaultBranch}
												</small>
											</div>
											<span className="starBadge row">
												<Star />
												{repo.stars.toLocaleString()}
											</span>
										</div>
										<p>{repo.description || "No description provided."}</p>
										<div className="row cardActions">
											<button
												type="button"
												className="primary"
												disabled={busy}
												onClick={() => inspectRepo(repo)}
											>
												<FileCode2 />
												Browse scripts
											</button>
											{repo.htmlUrl && (
												<a
													className="linkBtn"
													href={repo.htmlUrl}
													target="_blank"
													rel="noreferrer"
												>
													<ExternalLink />
													GitHub
												</a>
											)}
										</div>
									</div>
								))}
								{!repos.length && !busy && (
									<p className="mutedEmpty">
										Click <strong>Search GitHub</strong> or pick a quick topic
										above to browse public Luau repositories.
									</p>
								)}
							</div>
						)}
					</div>
				)}

				{tab === "snippets" && (
					<div className="cardGrid">
						{robloxSnippets.map((snip) => (
							<div key={snip.label} className="scriptCard">
								<b>{snip.label}</b>
								<p>{snip.desc}</p>
								<pre className="snippetPreview">{snip.code.trim()}</pre>
								<div className="row cardActions">
									<button
										type="button"
										className="primary"
										onClick={() => insertCode(snip.code)}
									>
										<Plus />
										Insert at cursor
									</button>
									<button type="button" onClick={() => copy(snip.code)}>
										<Copy />
										Copy
									</button>
								</div>
							</div>
						))}
					</div>
				)}
			</section>
		</div>
	);
});
