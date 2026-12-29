import type { Issue } from "./state.ts";

export type Log = {
	id: number;
	time: string;
	msg: string;
	kind: string;
	source: string;
};
export type SourceLocation = {
	id: string;
	line: number;
	col: number;
	label: string;
};

export const levels: Record<string, string> = {
	Info: "INFO",
	Success: "OK",
	Warning: "WARN",
	Error: "ERR",
};

export function logView(entry: Log) {
	return entry.kind === "Error"
		? "Errors"
		: entry.kind === "Warning"
			? "Warnings"
			: "Output";
}

export function visibleLogs(
	logs: Log[],
	view: string,
	source: string,
	needle: string,
) {
	return logs.filter(
		(entry) =>
			(view === "Output" || logView(entry) === view) &&
			(!source || entry.source === source) &&
			(!needle ||
				[entry.time, entry.kind, entry.source, entry.msg]
					.join(" ")
					.toLowerCase()
					.includes(needle)),
	);
}

export function consoleText(
	events: Log[],
	issues: Issue[],
	filename: string,
	timestamps: boolean,
) {
	return [
		...events.map((l) =>
			[
				timestamps ? l.time : "",
				levels[l.kind] ?? l.kind,
				l.source + ":",
				l.msg,
			]
				.filter(Boolean)
				.join(" "),
		),
		...issues.map(
			(i) =>
				`${filename} (${i.line},${i.col}) ${i.error ? "ERR" : "WARN"} ${i.message}`,
		),
	].join("\n");
}

// Log text can only refer to an already-open document. Require an unambiguous
// basename or a full matching path when two tabs have the same name.
export function locationResolver(ids: string[]) {
	const paths = ids.map((id) => ({ id, path: id.replaceAll("\\", "/") }));
	paths.sort((a, b) => b.path.length - a.path.length);
	const names = new Map<string, string | null>();
	for (const { id, path } of paths) {
		const name = path.slice(path.lastIndexOf("/") + 1);
		names.set(name, names.has(name) ? null : id);
	}
	const byName = Array.from(names).sort(([a], [b]) => b.length - a.length);
	return (message: string): SourceLocation | undefined => {
		const text = message.replaceAll("\\", "/");
		const pattern =
			/(\.(?:luau?|txt))(?:["']\]?)?(?::(\d+)(?::(\d+))?|\s*\((\d+),\s*(\d+)\))/gi;
		for (const match of text.matchAll(pattern)) {
			const line = Number(match[2] ?? match[4]);
			const col = Number(match[3] ?? match[5] ?? 1);
			if (
				!Number.isSafeInteger(line) ||
				!Number.isSafeInteger(col) ||
				line < 1 ||
				col < 1
			)
				continue;
			const before = text.slice(0, match.index + match[1].length);
			const endsWith = (value: string) =>
				before.endsWith(value) &&
				(value.length === before.length ||
					/[\s"'(@[]/.test(before[before.length - value.length - 1]));
			let id = paths.find((entry) => endsWith(entry.path))?.id;
			if (!id) {
				for (const [name, file] of byName) {
					if (endsWith(name)) {
						id = file ?? undefined;
						break;
					}
				}
			}
			if (id)
				return {
					id,
					line,
					col,
					label: id.split(/[\\/]/).at(-1) + ":" + line + ":" + col,
				};
		}
	};
}
