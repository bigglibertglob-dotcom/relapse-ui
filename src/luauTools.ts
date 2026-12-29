import { literals } from "./plugins.ts";

export type CodeSymbol = {
	name: string;
	kind: "Function" | "Method" | "Variable" | "Class" | "Constant";
	line: number;
	column: number;
};

/** Index declarations in the unsaved buffer, preserving offsets inside long comments. */
export function symbolsIn(source: string) {
	let code = "";
	let at = 0;
	for (const span of literals(source)) {
		code +=
			source.slice(at, span.start) +
			source.slice(span.start, span.end).replace(/[^\n]/g, " ");
		at = span.end;
	}
	code += source.slice(at);
	const result: CodeSymbol[] = [];
	const lines = code.split("\n");
	for (const [index, row] of lines.entries()) {
		const fn = /^\s*(?:local\s+)?function\s+([a-zA-Z_]\w*(?:[.:]\w+)*)/d.exec(
			row,
		);
		const type = /^\s*(?:export\s+)?type\s+([a-zA-Z_]\w*)/d.exec(row);
		const assigned =
			/^\s*(?:local\s+)?([a-zA-Z_]\w*(?:\.\w+)*)\s*=\s*function\b/d.exec(row);
		const declaration =
			/^\s*local\s+([a-zA-Z_]\w*(?:\s*,\s*[a-zA-Z_]\w*)*)/d.exec(row);
		const match = fn ?? type ?? assigned ?? declaration;
		if (!match || match[1] === "function") continue;
		let start = match.indices![1][0];
		for (const name of match[1].split(/\s*,\s*/)) {
			const offset = row.indexOf(name, start);
			const kind = type
				? "Class"
				: fn || assigned
					? /[.:]/.test(name)
						? "Method"
						: "Function"
					: /^[A-Z][A-Z0-9_]+$/.test(name)
						? "Constant"
						: "Variable";
			result.push({ name, kind, line: index + 1, column: offset + 1 });
			start = offset + name.length;
		}
	}
	return result;
}

type Member = [
	name: string,
	signature: string,
	snippet: string,
	description: string,
];
const instances: Member[] = [
	[
		"FindFirstChild",
		"(name: string, recursive?: boolean)",
		'FindFirstChild("${1:Name}")',
		"Look up a child by name. Returns nil if it is missing.",
	],
	[
		"WaitForChild",
		"(name: string, timeout?: number)",
		'WaitForChild("${1:Name}")',
		"Wait for a named child, optionally with a timeout.",
	],
	[
		"GetChildren",
		"()",
		"GetChildren()",
		"List the direct children of this instance.",
	],
	["GetDescendants", "()", "GetDescendants()", "List children at every depth."],
	[
		"GetAttribute",
		"(name: string)",
		'GetAttribute("${1:Name}")',
		"Read a named attribute.",
	],
	[
		"SetAttribute",
		"(name: string, value: any)",
		'SetAttribute("${1:Name}", ${2:value})',
		"Set an attribute, or pass nil to remove it.",
	],
	[
		"IsA",
		"(className: string)",
		'IsA("${1:BasePart}")',
		"Check the class or a base class of an instance.",
	],
	[
		"Clone",
		"()",
		"Clone()",
		"Copy an instance and its archivable descendants.",
	],
	["Destroy", "()", "Destroy()", "Remove the instance and its descendants."],
];
const members: Record<string, Member[]> = {
	"game:": [
		[
			"GetService",
			"(name: string)",
			'GetService("${1:Players}")',
			"Get a service by its class name.",
		],
		...instances,
	],
	"Players:": [
		["GetPlayers", "()", "GetPlayers()", "List players currently connected."],
		...instances,
	],
	"task.": [
		[
			"wait",
			"(seconds?: number)",
			"wait($0)",
			"Yield the running thread until a later heartbeat.",
		],
		[
			"delay",
			"(seconds: number, callback: function)",
			"delay(${1:1}, function()\n\t$0\nend)",
			"Schedule a callback after a delay.",
		],
		[
			"defer",
			"(callback: function)",
			"defer(function()\n\t$0\nend)",
			"Defer work until the current resumption cycle ends.",
		],
		[
			"spawn",
			"(callback: function)",
			"spawn(function()\n\t$0\nend)",
			"Schedule a function to run immediately.",
		],
	],
	"math.": [
		[
			"clamp",
			"(value: number, min: number, max: number)",
			"clamp(${1:value}, ${2:0}, ${3:1})",
			"Limit a value to a range.",
		],
		[
			"floor",
			"(value: number)",
			"floor(${1:value})",
			"Round down to an integer.",
		],
		[
			"round",
			"(value: number)",
			"round(${1:value})",
			"Round to the nearest integer.",
		],
		["abs", "(value: number)", "abs(${1:value})", "Return the absolute value."],
		[
			"random",
			"(min: number, max: number)",
			"random(${1:1}, ${2:10})",
			"Pick a random integer in the inclusive range.",
		],
	],
	"table.": [
		[
			"insert",
			"(list: table, value: any)",
			"insert(${1:list}, ${2:value})",
			"Append a value to a list.",
		],
		[
			"remove",
			"(list: table, index?: number)",
			"remove(${1:list}, ${2:index})",
			"Remove and return a list element.",
		],
		[
			"concat",
			"(list: table, separator?: string)",
			'concat(${1:list}, "${2:, }")',
			"Join a list into one string.",
		],
		[
			"sort",
			"(list: table, compare?: function)",
			"sort(${1:list})",
			"Sort the list in place.",
		],
		[
			"clear",
			"(list: table)",
			"clear(${1:list})",
			"Remove all entries from a table.",
		],
	],
	"Instance.": [
		[
			"new",
			"(className: string)",
			'new("${1:Part}")',
			"Create an instance by class name.",
		],
	],
	"Vector3.": [
		[
			"new",
			"(x: number, y: number, z: number)",
			"new(${1:0}, ${2:0}, ${3:0})",
			"Build a three-dimensional vector.",
		],
	],
	"Color3.": [
		[
			"fromRGB",
			"(red: number, green: number, blue: number)",
			"fromRGB(${1:255}, ${2:255}, ${3:255})",
			"Build a color from channels in the range 0–255.",
		],
	],
};
const signal: Member[] = [
	[
		"Connect",
		"(callback: function)",
		"Connect(function(${1:value})\n\t$0\nend)",
		"Call a function whenever the signal fires.",
	],
	[
		"Once",
		"(callback: function)",
		"Once(function(${1:value})\n\t$0\nend)",
		"Call a function once when the signal next fires.",
	],
	["Wait", "()", "Wait()", "Yield until the signal fires."],
];

export function memberSuggestions(prefix: string): Member[] {
	const receiver = /([a-zA-Z_]\w*[.:])$/.exec(prefix)?.[1];
	if (!receiver) return [];
	if (Object.hasOwn(members, receiver)) return members[receiver];
	if (
		/(?:Added|Removing|Changed|Event|Touched|Heartbeat|Activated|Stepped|Completed):$/.test(
			receiver,
		)
	)
		return signal;
	return receiver.endsWith(":") ? [...instances, ...signal] : [];
}
