import {
	ArrowDownToLine,
	CircleAlert,
	CircleCheck,
	CircleX,
	Clock3,
	Download,
	Pause,
	Play,
	FileCode2,
	Copy,
	Info,
	ListFilter,
	Maximize2,
	Minimize2,
	Search,
	Terminal,
	Trash2,
	TriangleAlert,
	X,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Issue } from "./state";

import {
	consoleText,
	levels,
	locationResolver,
	visibleLogs,
	type Log,
	type SourceLocation,
} from "./consoleTools";

type Props = {
	logs: Log[];
	tabIds: string[];
	openLocation: (location: SourceLocation) => void;
	exportText: (text: string) => void;
	issues: Issue[];
	view: string;
	select: (s: string) => void;
	filename: string;
	paused: boolean;
	jump: (issue: Issue) => void;
	copy: (s: string) => void;
	clear: (entries: Log[]) => void;
	max: boolean;
	toggle: () => void;
	close: () => void;
};

export const Console = memo(function Console({
	logs: incoming,
	tabIds,
	openLocation,
	exportText,
	issues,
	view,
	select,
	filename,
	paused,
	jump,
	copy,
	clear,
	max,
	toggle,
	close,
}: Props) {
	const [snapshot, freeze] = useState<Log[] | null>(null);
	const [source, chooseSource] = useState("");
	const logs = snapshot ?? incoming;
	const sources = useMemo(
		() => Array.from(new Set(logs.map((l) => l.source))).sort(),
		[logs],
	);
	const resolve = useMemo(() => locationResolver(tabIds), [tabIds]);
	const pending = snapshot
		? incoming.filter((l) => l.id > (snapshot.at(-1)?.id ?? 0)).length
		: 0;
	const [filter, query] = useState(""),
		[searching, search] = useState(false),
		[time, timestamps] = useState(true),
		[follow, auto] = useState(true);
	const list = useRef<HTMLDivElement>(null);
	const input = useRef<HTMLInputElement>(null);
	const filterButton = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (searching) input.current?.focus();
	}, [searching]);

	const problemErrCount = useMemo(
		() => issues.filter((i) => i.error).length,
		[issues],
	);
	const problemWarnCount = issues.length - problemErrCount;

	const warnCount =
		problemWarnCount + logs.filter((l) => l.kind === "Warning").length;
	const errCount =
		problemErrCount + logs.filter((l) => l.kind === "Error").length;

	const needle = filter.trim().toLowerCase();

	const events = useMemo(
		() => visibleLogs(logs, view, source, needle),
		[logs, view, source, needle],
	);
	const locations = useMemo(
		() => events.map((l) => resolve(l.msg)),
		[events, resolve],
	);

	const results = useMemo(
		() =>
			issues.filter(
				(i) =>
					(view === "Problems" ||
						(!source && view === (i.error ? "Errors" : "Warnings"))) &&
					(!needle ||
						(filename + " " + i.message + " " + i.line)
							.toLowerCase()
							.includes(needle)),
			),
		[issues, view, filename, needle, source],
	);

	const total = events.length + results.length;

	function text() {
		return consoleText(events, results, filename, time);
	}

	function reset() {
		chooseSource("");
		query("");
		search(false);
		filterButton.current?.focus();
	}

	useEffect(() => {
		const el = list.current;
		if (el && follow && view !== "Problems") el.scrollTop = el.scrollHeight;
	}, [logs, follow, view, filter, source]);

	return (
		<>
			<div className="row views">
				<button
					type="button"
					className={view === "Problems" ? "active" : ""}
					aria-pressed={view === "Problems"}
					onClick={() => {
						reset();
						select("Problems");
					}}
				>
					<CircleAlert />
					Problems
					<em>
						{problemErrCount}/{problemWarnCount}
					</em>
				</button>
				<button
					type="button"
					className={view !== "Problems" ? "active" : ""}
					aria-pressed={view !== "Problems"}
					onClick={() => select("Output")}
				>
					<Terminal />
					Output<em>{logs.length}</em>
				</button>
				<div className="grow" />
				{view !== "Problems" && (
					<div className="severity row">
						{["Output", "Warnings", "Errors"].map((key) => (
							<button
								type="button"
								key={key}
								title={
									key === "Output"
										? "All messages"
										: key + " · " + (key === "Warnings" ? warnCount : errCount)
								}
								aria-pressed={view === key}
								onClick={() => select(key)}
							>
								{key === "Output" ? "All" : key}
							</button>
						))}
					</div>
				)}
				<div className="filter row">
					{view !== "Problems" && (searching || source) && (
						<select
							aria-label="Filter by source"
							value={source}
							onChange={(e) => chooseSource(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Escape") reset();
							}}
						>
							<option value="">All sources</option>
							{source && !sources.includes(source) && <option>{source}</option>}
							{sources.map((name) => (
								<option key={name}>{name}</option>
							))}
						</select>
					)}
					<Search />
					<input
						ref={input}
						aria-label={`Filter ${view.toLowerCase()}`}
						placeholder="Filter…"
						value={filter}
						onChange={(e) => query(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Escape") reset();
						}}
					/>
					{(source || filter) && <small role="status">{total}</small>}
					{(view !== "Problems" || filter) && (
						<button
							type="button"
							ref={filterButton}
							title={
								searching || source || filter
									? "Reset filter"
									: "Filter by source"
							}
							onClick={() =>
								searching || source || filter ? reset() : search(true)
							}
						>
							{searching || source || filter ? <X /> : <ListFilter />}
						</button>
					)}
				</div>
				<div className="tools row">
					{view !== "Problems" && (
						<>
							<button
								type="button"
								className="pauseFeed"
								title={
									snapshot
										? `Resume messages · ${pending} new`
										: "Pause messages"
								}
								aria-pressed={!!snapshot}
								onClick={() => freeze(snapshot ? null : incoming)}
							>
								{snapshot ? (
									<>
										<Play />
										<span>{pending ? `+${pending}` : "Paused"}</span>
									</>
								) : (
									<Pause />
								)}
							</button>
							<button
								type="button"
								title="Show timestamps"
								aria-pressed={time}
								onClick={() => timestamps(!time)}
							>
								<Clock3 />
							</button>
							<button
								type="button"
								title="Follow output"
								aria-pressed={follow}
								onClick={() => auto(!follow)}
							>
								<ArrowDownToLine />
							</button>
						</>
					)}
					<button
						type="button"
						title="Copy visible messages"
						disabled={!total}
						onClick={() => copy(text())}
					>
						<Copy />
					</button>
					<button
						type="button"
						title="Save visible messages as text"
						disabled={!total}
						onClick={() => exportText(text())}
					>
						<Download />
					</button>
					{view !== "Problems" && (
						<button
							type="button"
							className="clearBtn"
							title={
								snapshot
									? "Resume before clearing"
									: "Clear visible " + view.toLowerCase()
							}
							disabled={!events.length || !!snapshot}
							onClick={() => clear(events)}
						>
							<Trash2 />
							<span>Clear</span>
						</button>
					)}
					<i />
					<button
						type="button"
						title={max ? "Restore panel" : "Expand panel"}
						onClick={toggle}
					>
						{max ? <Minimize2 /> : <Maximize2 />}
					</button>
					<button type="button" title="Close panel" onClick={close}>
						<X />
					</button>
				</div>
			</div>
			<div
				className="messages scroll"
				ref={list}
				onWheel={(e) => {
					if (
						e.deltaY < 0 &&
						view !== "Problems" &&
						e.currentTarget.scrollHeight > e.currentTarget.clientHeight
					)
						auto(false);
				}}
			>
				{events.map((l, i) => (
					<div className={"line row kind-" + l.kind} key={l.id}>
						{time && <time>{l.time}</time>}
						<span className={"level " + l.kind}>
							{levels[l.kind] ?? l.kind}
						</span>
						<button
							type="button"
							className="logSource"
							title={"Filter by " + l.source}
							onClick={() => {
								chooseSource(l.source);
								search(true);
							}}
						>
							{l.source}
						</button>
						<div>{l.msg}</div>
						{locations[i] && (
							<button
								className="logJump"
								title={`Go to ${locations[i].id} at line ${locations[i].line}`}
								type="button"
								onClick={() => openLocation(locations[i]!)}
							>
								<FileCode2 />
								{locations[i].label}
							</button>
						)}
					</div>
				))}
				{results.map((i, k) => (
					<button
						type="button"
						className="line"
						key={k}
						onClick={() => jump(i)}
					>
						{i.error ? (
							<CircleX className="Error" />
						) : (
							<TriangleAlert className="Warning" />
						)}
						<b>{filename}</b>
						<code>
							Ln {i.line}, Col {i.col}
						</code>
						<div>{i.message}</div>
					</button>
				))}
				{!total && (
					<div className="blank row">
						{filter || source ? (
							<Search />
						) : view === "Output" ? (
							<Terminal />
						) : view === "Problems" && paused ? (
							<Info />
						) : (
							<CircleCheck />
						)}
						{filter || source
							? "No matching messages"
							: view === "Output"
								? "Script output will appear here."
								: view === "Problems" && paused
									? "Syntax checks inactive"
									: "No " + view.toLowerCase() + " reported"}
					</div>
				)}
			</div>
		</>
	);
});
