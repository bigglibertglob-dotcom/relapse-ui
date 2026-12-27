import {
	ChevronDown,
	ChevronRight,
	Clock3,
	Code2,
	FilePlus2,
	FileText,
	Folder,
	FolderOpen,
	FolderPlus,
	GitBranch,
	Globe,
	Plus,
	RefreshCw,
	Search,
	Sparkles,
	Star,
	Wrench,
	X,
	Zap,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import { base, load, parent, type PluginMap } from "./state";

export function Lua({ id }: { id: string }) {
	if (id.endsWith(".txt")) return <FileText className="fileGlyph mutedGlyph" />;
	return (
		<Code2
			className={
				"fileGlyph " + (id.endsWith(".lua") ? "luaGlyph" : "luauGlyph")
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
	pick: () => void;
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
	pick,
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
	const [target, select] = useState(root);
	const [openPlugin, setOpenPlugin] = useState<string>("");
	const [showPlugins, setShowPlugins] = useState(() =>
		load("pluginsOpen", true),
	);

	const directory = items.get(target) ? target : root;

	const recentsList = useMemo(() => {
		const merged = [...new Set([...favorites, ...recent])];
		return merged.slice(0, 7);
	}, [favorites, recent]);

	const searchResults = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return [];
		return [...new Set([...items.keys(), ...favorites, ...recent, ...auto])].filter(
			(id) => !items.get(id) && base(id).toLowerCase().includes(q),
		);
	}, [query, items, favorites, recent, auto]);

	const children = useMemo(() => {
		const map = new Map<string, [string, boolean][]>();
		for (const entry of items) {
			const dir = parent(entry[0]);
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
		const fav = favorites.includes(id);
		const isOnline = id.startsWith("online:") || id.startsWith("github:");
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

	function fileRow(id: string, depth = 0) {
		const fav = favorites.includes(id);
		return (
			<div
				key={id}
				className={"file row " + (id === active ? "selected" : "")}
				style={{ paddingLeft: 10 + depth * 14 }}
			>
				<button
					type="button"
					className="grow"
					onClick={() => {
						open(id);
						select(parent(id));
					}}
					title={id}
				>
					<Lua id={id} />
					<span>{base(id)}</span>
				</button>
				<button
					type="button"
					className={"hover " + (fav ? "pinned" : "")}
					title={fav ? "Remove favorite" : "Pin favorite"}
					onClick={() => star(id)}
				>
					<Star fill={fav ? "currentColor" : "none"} />
				</button>
			</div>
		);
	}

	function tree(dir: string, depth = 0): React.ReactNode {
		return children.get(dir)?.map(([id, folder]) => {
			if (!folder) return fileRow(id, depth);
			const shown = expanded.includes(id);
			const Icon = shown ? FolderOpen : Folder;
			return (
				<div key={id}>
					<button
						type="button"
						className={"folder " + (target === id ? "target" : "")}
						style={{ paddingLeft: 8 + depth * 14 }}
						onClick={() => {
							select(id);
							toggle(id);
						}}
					>
						<ChevronRight className={shown ? "down" : ""} />
						<Icon />
						<span>{base(id)}</span>
					</button>
					{shown && tree(id, depth + 1)}
				</div>
			);
		});
	}

	const anyPlugin =
		plugins.git ||
		plugins.github ||
		plugins.tools ||
		plugins.showcase ||
		plugins.autoexec;

	return (
		<>
			<label className="input sidebarSearch">
				<Search />
				<input
					value={query}
					placeholder="Search files…"
					onChange={(e) => search(e.target.value)}
				/>
				{query && (
					<button
						type="button"
						title="Clear search"
						onClick={() => search("")}
					>
						<X />
					</button>
				)}
			</label>

			<div className="scroll grow sidebarScroll">
				{query ? (
					<div className="searchList">
						{searchResults.map((id) => fileRow(id))}
						{!searchResults.length && (
							<small className="mutedEmpty">No matching scripts</small>
						)}
					</div>
				) : (
					<>
						<section className="sideSection">
							<div className="sideHead row">
								<Clock3 />
								<span>Recents</span>
							</div>
							{recentsList.length ? (
								recentsList.map((id) => recentRow(id))
							) : (
								<small className="mutedNote">
									Opened scripts appear here.
								</small>
							)}
							<div className="row createPair">
								<button
									type="button"
									title={"New file in " + base(directory)}
									onClick={() => create(directory, false)}
								>
									<Plus />
									New File
								</button>
								<button
									type="button"
									title={"New folder in " + base(directory)}
									onClick={() => create(directory, true)}
								>
									<FolderPlus />
									New Folder
								</button>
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
													{gitBranch && <em className="branchTag">{gitBranch}</em>}
													<ChevronDown
														className={openPlugin === "git" ? "flip" : ""}
													/>
												</button>
												{openPlugin === "git" && (
													<div className="pluginBody">
														<button type="button" onClick={() => runGit("status")}>
															Status
														</button>
														<button type="button" onClick={() => runGit("diff")}>
															Diff
														</button>
														<button type="button" onClick={() => runGit("log")}>
															Log
														</button>
														<button type="button" onClick={() => runGit("add_all")}>
															Stage All
														</button>
														<button type="button" onClick={() => runGit("commit")}>
															Commit…
														</button>
														<button type="button" onClick={() => runGit("pull")}>
															Pull
														</button>
														<button type="button" onClick={() => runGit("push")}>
															Push
														</button>
														<button type="button" onClick={() => runGit("init")}>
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

						<section className="sideSection treeSection">
							<div className="sideHead row treeHead">
								<span className="grow treeTitle" title={root}>
									{base(root)}
								</span>
								<button
									type="button"
									title={"New file in " + base(directory)}
									onClick={() => create(directory, false)}
								>
									<FilePlus2 />
								</button>
								<button type="button" title="Refresh files" onClick={refresh}>
									<RefreshCw />
								</button>
								<button type="button" title="Open folder" onClick={pick}>
									<FolderOpen />
								</button>
							</div>
							<div className="treeBody">{tree(root)}</div>
						</section>
					</>
				)}
			</div>
		</>
	);
});
