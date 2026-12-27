import {
	ArrowDownToLine,
	CircleAlert,
	CircleCheck,
	CircleX,
	Clock3,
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

export type Log = { time: string; msg: string; kind: string; source: string };

type Props = {
	logs: Log[];
	issues: Issue[];
	view: string;
	select: (s: string) => void;
	filename: string;
	paused: boolean;
	jump: (issue: Issue) => void;
	copy: (s: string) => void;
	clear: () => void;
	max: boolean;
	toggle: () => void;
	close: () => void;
};

const levels: Record<string, string> = {
	Info: "INFO",
	Success: "OK",
	Warning: "WARN",
	Error: "ERR",
};

export const Console = memo(function Console({
	logs,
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

	const errCount = useMemo(
		() => issues.filter((i) => i.error).length,
		[issues],
	);
	const warnCount = issues.length - errCount;

	const needle = filter.trim().toLowerCase();

	const events = useMemo(
		() =>
			logs.filter(
				(l) =>
					(view === "Output" || view === l.kind + "s") &&
					(!needle ||
						(l.time + " " + l.kind + " " + l.source + " " + l.msg)
							.toLowerCase()
							.includes(needle)),
			),
		[logs, view, needle],
	);

	const results = useMemo(
		() =>
			issues.filter(
				(i) =>
					(view === "Problems" || view === (i.error ? "Errors" : "Warnings")) &&
					(!needle ||
						(filename + " " + i.message + " " + i.line)
							.toLowerCase()
							.includes(needle)),
			),
		[issues, view, filename, needle],
	);

	const total = events.length + results.length;

	function copyView() {
		copy(
			[
				...events.map((l) =>
					[time ? l.time : "", levels[l.kind], l.source + ":", l.msg]
						.filter(Boolean)
						.join(" "),
				),
				...results.map(
					(i) => filename + " (" + i.line + "," + i.col + ") " + i.message,
				),
			].join("\n"),
		);
	}

	function reset() {
		query("");
		search(false);
		filterButton.current?.focus();
	}

	useEffect(() => {
		const el = list.current;
		if (el && follow && view === "Output") el.scrollTop = el.scrollHeight;
	}, [logs, follow, view, filter]);

	return (
		<>
			<div className="row views">
				{!searching && (
					<>
						<button
							type="button"
							className={view === "Problems" ? "active" : ""}
							aria-pressed={view === "Problems"}
							onClick={() => select("Problems")}
						>
							<CircleAlert />
							Problems
							<em className={errCount ? "Error" : warnCount ? "Warning" : ""}>
								{errCount}/{warnCount}
							</em>
						</button>
						<button
							type="button"
							className={view === "Output" ? "active" : ""}
							aria-pressed={view === "Output"}
							onClick={() => select("Output")}
						>
							<Terminal />
							Output
							{logs.length > 0 && <em>{logs.length}</em>}
						</button>
						<button
							type="button"
							className={view === "Warnings" ? "active" : ""}
							aria-pressed={view === "Warnings"}
							onClick={() => select("Warnings")}
						>
							Warnings
							{warnCount > 0 && <em className="Warning">{warnCount}</em>}
						</button>
						<button
							type="button"
							className={view === "Errors" ? "active" : ""}
							aria-pressed={view === "Errors"}
							onClick={() => select("Errors")}
						>
							Errors
							{errCount > 0 && <em className="Error">{errCount}</em>}
						</button>
					</>
				)}
				{searching ? (
					<label className="filter row grow">
						<ListFilter />
						<input
							ref={input}
							aria-label={`Filter ${view.toLowerCase()}`}
							placeholder={"Filter " + view.toLowerCase()}
							value={filter}
							onChange={(e) => query(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Escape") reset();
							}}
						/>
						<small role="status">{total} matches</small>
					</label>
				) : (
					<div className="grow" />
				)}
				<div className="tools row">
					<button
						type="button"
						ref={filterButton}
						title={searching ? "Close filter" : "Filter messages"}
						onClick={() => (searching ? reset() : search(true))}
					>
						{searching ? <X /> : <Search />}
					</button>
					{view !== "Problems" && (
						<>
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
						onClick={copyView}
					>
						<Copy />
					</button>
					{view !== "Problems" && (
						<button
							type="button"
							className="clearBtn"
							title="Clear output"
							disabled={!logs.length}
							onClick={clear}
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
						view === "Output" &&
						e.currentTarget.scrollHeight > e.currentTarget.clientHeight
					)
						auto(false);
				}}
			>
				{events.map((l, i) => (
					<div className={"line row kind-" + l.kind} key={i}>
						{time && <time>{l.time}</time>}
						<span className={"level " + l.kind}>
							{levels[l.kind] ?? l.kind}
						</span>
						<b>{l.source}</b>
						<div>{l.msg}</div>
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
						{filter ? (
							<Search />
						) : view === "Output" ? (
							<Terminal />
						) : paused ? (
							<Info />
						) : (
							<CircleCheck />
						)}
						{filter
							? "No matching messages"
							: view === "Output"
								? "Output cleared"
								: paused
									? "Syntax checks inactive"
									: "No " + view.toLowerCase() + " reported"}
					</div>
				)}
			</div>
		</>
	);
});
