/** One debounce clock per open document, independent of the active pane. */
export function delayedSaves() {
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	function cancel(id: string) {
		clearTimeout(timers.get(id));
		timers.delete(id);
	}
	function clear() {
		for (const id of timers.keys()) cancel(id);
	}
	function schedule(id: string, save: (id: string) => void) {
		cancel(id);
		timers.set(
			id,
			setTimeout(() => {
				timers.delete(id);
				save(id);
			}, 1000),
		);
	}
	return { schedule, cancel, clear };
}

/** Monaco keeps the BOM outside its editable text. Only transform the body. */
export function prepareText(
	text: string,
	eol: string,
	options: { trimWhitespace: boolean; finalNewline: boolean },
) {
	let body = options.trimWhitespace
		? text.replace(/[ \t]+(?=\r?\n|$)/g, "")
		: text;
	if (options.finalNewline && body && !body.endsWith("\n")) body += eol;
	return body;
}

/** Only a pair of restorable files can reopen as a split. */
export function savedLayout(
	ids: string[],
	active: string,
	other: string,
	right: boolean,
) {
	const tabs = ids.filter((id) => !id.startsWith("untitled:"));
	const split =
		active !== other && tabs.includes(active) && tabs.includes(other);
	return {
		tabs,
		active: tabs.includes(active)
			? active
			: tabs.includes(other)
				? other
				: (tabs[0] ?? ""),
		other: split ? other : "",
		right: split && right,
	};
}

/** A recovered buffer must never accidentally replace its source on Save. */
export function recoveryDraft(name: string, text: string, open: string[]) {
	const dot = name.lastIndexOf(".");
	const stem = dot > 0 ? name.slice(0,dot) : name;
	const ext = dot > 0 ? name.slice(dot) : ".luau";
	let n = 1;
	let id = `untitled:/${stem} (recovered)${ext}`;
	while (open.includes(id)) id = `untitled:/${stem} (recovered ${++n})${ext}`;
	return {id, text, dirty:true, version:0, saved:"", origin:"Recovered"};
}
