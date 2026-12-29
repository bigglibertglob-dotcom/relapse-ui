import {
	ChevronDown,
	ChevronRight,
	Clock3,
	Code2,
	FilePlus2,
	FileText,
	Folder,
	FolderOpen,
	GitBranch,
	Globe,
	RefreshCw,
	Search,
	SearchX,
	Sparkles,
	Star,
	Wrench,
	X,
	Zap,
} from "lucide-react";
import {
	type CSSProperties,
	memo,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { base, load, type PluginMap, parent } from "./state";
import "./explorer.css";

export function Lua({ id }: { id: string }) {
	if (id.toLowerCase().endsWith(".txt"))
		return <FileText className="fileGlyph mutedGlyph" />;
	return (
		<Code2
			className={
				"fileGlyph " +
				(id.toLowerCase().endsWith(".lua") ? "luaGlyph" : "luauGlyph")
			}
		/>
	);
}

type Props = {
	auto: string[];
	queue: (id: string) => void;
	root: string;
	items: Map<string, boolean>;
	expanded: string[];
	toggle: (path: string) => void;
	active: string;
	open: (path: string) => void;
	favorites: string[];
	star: (id: string) => void;
	recent: string[];
	create: (path: string, folder: boolean) => void;
	refresh: () => void;
	pickFolder: () => void;
	plugins: PluginMap;
	gitBranch: string;
	runGit: (action: string) => void;
	openOnline: (tab?: "library" | "github" | "snippets") => void;
	runTool: (tool: string) => void;
	onOpenRelapseDir?: (kind: "workspace" | "autoexec") => void;
	onSyncAutoexec?: () => void;
	relapseConnected?: boolean;
};

const order = new Intl.Collator();

// Normalize only for comparing folders. Use the original IDs for file actions.
function folderPath(path: string) {
	return `${path.replace(/\\/g, "/").replace(/\/+$/, "")}/`;
}

function highlightMatch(name: string, query: string) {
	if (!query) return name;
	const start = name.toLowerCase().indexOf(query);
	if (start < 0) return name;
	const end = start + query.length;
	return (
		<>
			{name.slice(0, start)}
			<mark>{name.slice(start, end)}</mark>
			{name.slice(end)}
		</>
	);
}

export const Explorer = memo(function Explorer({
	auto,
	queue,
	root,
	items,
	expanded,
	toggle,
	active,
	open,
	favorites,
	star,
	recent,
	create,
	refresh,
	pickFolder,
	plugins,
	gitBranch,
	runGit,
	openOnline,
	runTool,
	onOpenRelapseDir,
	onSyncAutoexec,
	relapseConnected,
}: Props) {
	const [query, search] = useState("");
	const searchInput = useRef<HTMLInputElement>(null);
	const scroller = useRef<HTMLDivElement>(null);
	const treeScroll = useRef(0);
	const [target, select] = useState(root);
	const [openPlugin, setOpenPlugin] = useState<string>("");
	const [showPlugins, setShowPlugins] = useState(() =>
		load("pluginsOpen", false),
	);
	const [showRecent, setShowRecent] = useState(true);

	const directory = items.get(target) ? target : root;
	const nested = directory !== root;
	const rootPath = folderPath(root);
	const rootName = base(rootPath.slice(0, -1)) || root || "Workspace";
	const targetTitle = `New items in ${directory}. Reset to ${root}`;
	const filter = query.trim().toLowerCase();

	// A refresh can remove the target. Recreating that folder shouldn't silently
	// redirect future creations back into it.
	useEffect(() => {
		if (target !== directory) select(directory);
	}, [target, directory]);

	useLayoutEffect(() => {
		if (scroller.current)
			scroller.current.scrollTop = filter ? 0 : treeScroll.current;
	}, [filter]);

	function inWorkspace(id: string) {
		return items.has(id) || id.replace(/\\/g, "/").startsWith(rootPath);
	}

	function folderLabel(dir: string) {
		if (!dir) return rootName;
		const path = folderPath(dir);
		if (!path.startsWith(rootPath)) return dir;
		return path.slice(rootPath.length, -1) || rootName;
	}

	function clearSearch() {
		search("");
		searchInput.current?.focus();
	}

	const recentsList = useMemo(() => {
		const merged = [...new Set([...favorites, ...recent])];
		return merged.slice(0, 7);
	}, [favorites, recent]);

	const searchResults = useMemo(() => {
		if (!filter) return [];
		return [
			...new Set([...items.keys(), ...favorites, ...recent, ...auto]),
		].filter((id) => !items.get(id) && base(id).toLowerCase().includes(filter));
	}, [filter, items, favorites, recent, auto]);

	const children = useMemo(() => {
		const map = new Map<string, [string, boolean][]>();
		for (const entry of items) {
			const dir = folderPath(parent(entry[0]));
			const list = map.get(dir);
			if (list) list.push(entry);
			else map.set(dir, [entry]);
		}
		for (const list of map.values())
			list.sort(
				([a, x], [b, y]) => Number(y) - Number(x) || order.compare(a, b),
			);
		return map;
	}, [items]);

	function togglePluginCard(id: string) {
		setOpenPlugin((prev) => (prev === id ? "" : id));
	}

	function togglePlugins() {
		const next = !showPlugins;
		setShowPlugins(next);
		try {
			localStorage.setItem("pluginsOpen", JSON.stringify(next));
		} catch {
			// The section still toggles; only remembering it needs storage.
		}
	}

	function recentRow(id: string) {
		const isOnline = id.startsWith("online:") || id.startsWith("github:");
		const fav = favorites.includes(id);
		const sub = isOnline ? "Online Hub" : parent(id) || root;
		return (
			<div
				key={id}
				className={"recentItem row " + (id === active ? "selected" : "")}
			>
				<button
					type="button"
					className={"starBtn " + (fav ? "pinned" : "")}
					title={fav ? "Unpin favorite" : "Pin to favorites"}
					onClick={() => star(id)}
				>
					{isOnline ? (
						<Globe />
					) : fav ? (
						<Star fill="currentColor" />
					) : (
						<Code2 />
					)}
				</button>
				<button
					type="button"
					className="recentMain grow"
					title={id}
					onClick={() => {
						open(id);
						if (!isOnline) select(parent(id));
					}}
				>
					<span className="recentName">{base(id)}</span>
					<small className="recentPath">{sub}</small>
				</button>
			</div>
		);
	}

	function fileRow(id: string, view: "tree" | "recent" | "search" = "tree") {
		const fav = favorites.includes(id);
		const name = base(id);
		const local = view !== "search" || inWorkspace(id);
		const detailed = local && view !== "tree";
		return (
			<div
				key={id}
				className={
					"file row" +
					(local ? " explorerFile" : "") +
					(detailed ? " explorerDetail" : "") +
					(id === active ? " selected" : "")
				}
				style={local ? undefined : { paddingLeft: 9 }}
			>
				<button
					type="button"
					className="grow"
					aria-current={(local && id === active) || undefined}
					onClick={() => {
						open(id);
						select(parent(id));
					}}
					title={id}
				>
					<Lua id={id} />
					{detailed ? (
						<span className="explorerLabel">
							<span>{highlightMatch(name, filter)}</span>
							<small dir="rtl">
								<bdi dir="ltr">{folderLabel(parent(id))}</bdi>
							</small>
						</span>
					) : (
						<span>{name}</span>
					)}
				</button>
				<button
					type="button"
					className={"hover " + (fav ? "pinned" : "")}
					title={fav ? "Remove favorite" : "Pin favorite"}
					aria-label={local ? `Pin ${name}` : undefined}
					aria-pressed={local ? fav : undefined}
					onClick={() => star(id)}
				>
					<Star fill={fav ? "currentColor" : "none"} />
				</button>
			</div>
		);
	}

	function tree(dir: string, depth = 0): React.ReactNode {
		const rows = children.get(folderPath(dir))?.map(([id, folder]) => {
			if (!folder) return fileRow(id);
			const shown = expanded.includes(id);
			const Icon = shown ? FolderOpen : Folder;
			return (
				<div key={id}>
					<button
						type="button"
						className={"folder " + (directory === id ? "target" : "")}
						title={id}
						aria-expanded={shown}
						onClick={() => {
							select(id);
							toggle(id);
						}}
					>
						<ChevronRight />
						<Icon />
						<span>{base(id)}</span>
					</button>
					{shown && tree(id, depth + 1)}
				</div>
			);
		});
		if (!depth) return rows;
		const content = rows ?? (
			<small className="explorerEmptyFolder">Empty folder</small>
		);
		// Keep room for the filename and pin at the narrowest sidebar width.
		if (depth > 5) return content;
		return (
			<div
				className="explorerChildren"
				style={{ "--explorer-depth": depth } as CSSProperties}
			>
				{content}
			</div>
		);
	}

	const anyPlugin =
		plugins.git ||
		plugins.github ||
		plugins.tools ||
		plugins.showcase ||
		plugins.autoexec;

	return (
		<>
			<search className="input sidebarSearch explorerFilter">
				<label>
					<Search />
					<input
						ref={searchInput}
						value={query}
						aria-label="Search files"
						onKeyDown={(e) => {
							if (e.key === "Escape" && !e.nativeEvent.isComposing)
								clearSearch();
						}}
						placeholder="Search files…"
						onChange={(e) => {
							if (!filter)
								treeScroll.current = scroller.current?.scrollTop ?? 0;
							search(e.target.value);
						}}
					/>
				</label>
				{query && (
					<button type="button" title="Clear search" onClick={clearSearch}>
						<X />
					</button>
				)}
			</search>

			<div ref={scroller} className="scroll grow sidebarScroll">
				{filter ? (
					<div className="searchList localExplorer">
						{searchResults.length ? (
							<>
								<div className="explorerCount" role="status">
									{searchResults.length}{" "}
									{searchResults.length === 1 ? "result" : "results"}
								</div>
								{searchResults.map((id) => fileRow(id, "search"))}
							</>
						) : (
							<div className="explorerEmpty">
								<SearchX />
								<span role="status">No matching files</span>
								<button type="button" onClick={clearSearch}>
									Show all files
								</button>
							</div>
						)}
					</div>
				) : (
					<>
						<section className="sideSection recentSection localExplorer">
							<button
								className="sideHead sideToggle row"
								type="button"
								aria-expanded={showRecent}
								onClick={() => setShowRecent(!showRecent)}
							>
								<Clock3 />
								<span className="grow">Recents</span>
								<ChevronRight />
							</button>
							{showRecent &&
								(recentsList.length ? (
									recentsList.map((id) => recentRow(id))
								) : (
									<small className="explorerRecentNote">
										Open a file, then use the star to pin it here.
									</small>
								))}
						</section>

						<div className="createRow row">
							<button
								type="button"
								title={`New file in ${directory}`}
								onClick={() => create(directory, false)}
							>
								+ New file
							</button>
							<button
								type="button"
								title={`New folder in ${directory}`}
								onClick={() => create(directory, true)}
							>
								New folder
							</button>
						</div>
						<section className="sideSection treeSection localExplorer">
							<div className="sideHead row treeHead">
								{nested ? (
									<button
										className="grow treeTitle"
										type="button"
										title={targetTitle}
										aria-label={targetTitle}
										onClick={() => select(root)}
									>
										<span dir="rtl">
											<bdi dir="ltr">
												{rootName === "/"
													? directory
													: `${rootName} / ${folderLabel(directory)}`}
											</bdi>
										</span>
										<X />
									</button>
								) : (
									<span className="grow treeTitle" title={root}>
										{rootName}
									</span>
								)}
								<button type="button" title="Open folder" onClick={pickFolder}>
									<FolderOpen />
								</button>
								<button type="button" title="Refresh files" onClick={refresh}>
									<RefreshCw />
								</button>
							</div>
							<div className="treeBody">
								{tree(root) ?? (
									<div className="explorerEmpty">
										<FolderOpen />
										<span>This folder is empty</span>
										<button type="button" onClick={() => create(root, false)}>
											<FilePlus2 /> New file
										</button>
									</div>
								)}
							</div>
						</section>
						{anyPlugin && (
							<section className="sideSection">
								<button
									type="button"
									className="sideHead sideToggle row"
									aria-expanded={showPlugins}
									title={showPlugins ? "Hide plugins" : "Show plugins"}
									onClick={togglePlugins}
								>
									<span className="grow">Plugins</span>
									<ChevronDown className={showPlugins ? "flip" : ""} />
								</button>

								{showPlugins && (
									<>
										{plugins.git && (
											<div className="pluginCard">
												<button
													type="button"
													className="pluginToggle row"
													aria-expanded={openPlugin === "git"}
													onClick={() => togglePluginCard("git")}
												>
													<span className="pluginStripe gitStripe" />
													<GitBranch />
													<span className="grow">Git</span>
													{gitBranch && (
														<em className="branchTag">{gitBranch}</em>
													)}
													<ChevronDown
														className={openPlugin === "git" ? "flip" : ""}
													/>
												</button>
												{openPlugin === "git" && (
													<div className="pluginBody">
														<button
															type="button"
															onClick={() => runGit("status")}
														>
															Status
														</button>
														<button
															type="button"
															onClick={() => runGit("diff")}
														>
															Diff
														</button>
														<button type="button" onClick={() => runGit("log")}>
															Log
														</button>
														<button
															type="button"
															onClick={() => runGit("add_all")}
														>
															Stage All
														</button>
														<button
															type="button"
															onClick={() => runGit("commit")}
														>
															Commit…
														</button>
														<button
															type="button"
															onClick={() => runGit("pull")}
														>
															Pull
														</button>
														<button
															type="button"
															onClick={() => runGit("push")}
														>
															Push
														</button>
														<button
															type="button"
															onClick={() => runGit("init")}
														>
															Init Repo
														</button>
													</div>
												)}
											</div>
										)}

										{plugins.github && (
											<div className="pluginCard">
												<button
													type="button"
													className="pluginToggle row"
													aria-expanded={openPlugin === "github"}
													onClick={() => togglePluginCard("github")}
												>
													<span className="pluginStripe ghStripe" />
													<Globe />
													<span className="grow">GitHub</span>
													<ChevronDown
														className={openPlugin === "github" ? "flip" : ""}
													/>
												</button>
												{openPlugin === "github" && (
													<div className="pluginBody">
														<button
															type="button"
															onClick={() => openOnline("github")}
														>
															Browse Repos
														</button>
														<button
															type="button"
															onClick={() => openOnline("library")}
														>
															Script Library
														</button>
														<button
															type="button"
															onClick={() => runTool("gh-url")}
														>
															Import URL…
														</button>
													</div>
												)}
											</div>
										)}

										{plugins.tools && (
											<div className="pluginCard">
												<button
													type="button"
													className="pluginToggle row"
													aria-expanded={openPlugin === "tools"}
													onClick={() => togglePluginCard("tools")}
												>
													<span className="pluginStripe toolStripe" />
													<Wrench />
													<span className="grow">Luau Tools</span>
													<ChevronDown
														className={openPlugin === "tools" ? "flip" : ""}
													/>
												</button>
												{openPlugin === "tools" && (
													<div className="pluginBody">
														<button
															type="button"
															onClick={() => runTool("format")}
														>
															Format Luau
														</button>
														<button
															type="button"
															onClick={() => runTool("strip")}
														>
															Strip Comments
														</button>
														<button
															type="button"
															onClick={() => runTool("stats")}
														>
															Analyze Script
														</button>
														<button
															type="button"
															onClick={() => runTool("strict")}
														>
															+ --!strict
														</button>
														<button
															type="button"
															onClick={() => runTool("services")}
														>
															+ Services
														</button>
													</div>
												)}
											</div>
										)}

										{plugins.showcase && (
											<div className="pluginCard">
												<button
													type="button"
													className="pluginToggle row"
													aria-expanded={openPlugin === "showcase"}
													onClick={() => togglePluginCard("showcase")}
												>
													<span className="pluginStripe showStripe" />
													<Sparkles />
													<span className="grow">Showcase</span>
													<ChevronDown
														className={openPlugin === "showcase" ? "flip" : ""}
													/>
												</button>
												{openPlugin === "showcase" && (
													<div className="pluginBody">
														<button
															type="button"
															onClick={() => runTool("demo-file")}
														>
															Write Demo
														</button>
														<button
															type="button"
															onClick={() => runTool("module-tpl")}
														>
															ModuleScript
														</button>
														<button
															type="button"
															onClick={() => openOnline("snippets")}
														>
															Snippets
														</button>
													</div>
												)}
											</div>
										)}

										{plugins.autoexec && (
											<div className="pluginCard">
												<button
													type="button"
													className="pluginToggle row"
													aria-expanded={openPlugin === "auto"}
													onClick={() => togglePluginCard("auto")}
												>
													<span className="pluginStripe autoStripe" />
													<Zap />
													<span className="grow">Autoexecute</span>
													<em className="branchTag">{auto.length}</em>
													<ChevronDown
														className={openPlugin === "auto" ? "flip" : ""}
													/>
												</button>
												{openPlugin === "auto" && (
													<div className="autoPanel">
														<div className="row autoTop">
															<small className="grow">
																{relapseConnected
																	? "Relapse linked · runs on attach"
																	: "Runs on Relapse attach"}
															</small>
															<button
																type="button"
																disabled={!active}
																onClick={() => queue(active)}
															>
																{auto.includes(active) ? "Remove" : "+ Active"}
															</button>
														</div>
														{auto.map((id) => (
															<div key={id} className="row autoItem">
																<button
																	type="button"
																	className="grow"
																	onClick={() => open(id)}
																>
																	{base(id)}
																</button>
																<button
																	type="button"
																	title="Remove"
																	onClick={() => queue(id)}
																>
																	<X />
																</button>
															</div>
														))}
														{(onSyncAutoexec || onOpenRelapseDir) && (
															<div className="row autoFoot">
																{onSyncAutoexec && (
																	<button
																		type="button"
																		disabled={!active}
																		title="Save active script into Relapse's autoexec folder"
																		onClick={onSyncAutoexec}
																	>
																		Save to autoexec/
																	</button>
																)}
																{onOpenRelapseDir && (
																	<button
																		type="button"
																		title="Open Relapse autoexec folder in Explorer"
																		onClick={() => onOpenRelapseDir("autoexec")}
																	>
																		Open folder
																	</button>
																)}
															</div>
														)}
													</div>
												)}
											</div>
										)}
									</>
								)}
							</section>
						)}
					</>
				)}
			</div>
		</>
	);
});
