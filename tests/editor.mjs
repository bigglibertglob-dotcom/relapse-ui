import assert from "node:assert/strict";
import test from "node:test";
import { delayedSaves, prepareText, recoveryDraft, savedLayout } from "../src/documents.ts";
import {
	defaults,
	importPrefs,
	join,
	migratePrefs,
	parent,
	shortcutError,
} from "../src/state.ts";
import { parseThemeExtension, themeFor } from "../src/themes.ts";

test("auto-save waits for each document independently and respects cancellation", (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const saves = delayedSaves();
	const writes = [];
	const save = (id) => writes.push(id);
	saves.schedule("A", save);
	t.mock.timers.tick(500);
	saves.schedule("B", save);
	saves.schedule("discarded", save);
	saves.cancel("discarded");
	t.mock.timers.tick(500);
	assert.deepEqual(writes, ["A"]);
	saves.schedule("B", save);
	t.mock.timers.tick(999);
	assert.deepEqual(writes, ["A"]);
	t.mock.timers.tick(1);
	assert.deepEqual(writes, ["A", "B"]);
	saves.schedule("A", save);
	saves.schedule("B", save);
	saves.clear();
	t.mock.timers.tick(1000);
	assert.deepEqual(writes, ["A", "B"]);
});

test("whitespace cleanup preserves the document's newline convention across saves", () => {
	const options = { trimWhitespace: true, finalNewline: true };
	for (const eol of ["\n", "\r\n"]) {
		const input = `  a  ${eol}\tb \t`;
		const saved = prepareText(input, eol, options);
		assert.equal(saved, `  a${eol}\tb${eol}`);
		assert.equal(prepareText(saved, eol, options), saved);
		assert.equal(prepareText(input, eol, defaults), input);
		assert.equal(prepareText("", eol, options), "");
	}
});

test("session restoration discards draft pane references and retains the saved companion", () => {
	const draft = "untitled:/draft.lua";
	const ids = ["a.lua", "b.lua", draft];
	for (const [active, other] of [
		[draft, "b.lua"],
		["b.lua", draft],
	]) {
		assert.deepEqual(savedLayout(ids, active, other, true), {
			tabs: ["a.lua", "b.lua"],
			active: "b.lua",
			other: "",
			right: false,
		});
	}
	assert.deepEqual(savedLayout(ids, "b.lua", "a.lua", true), {
		tabs: ["a.lua", "b.lua"],
		active: "b.lua",
		other: "a.lua",
		right: true,
	});
});

test("recovery opens a distinct unsaved copy, even for empty edits and repeated names", () => {
	const original = "Starter/Config.luau";
	const first = recoveryDraft("Config.luau", "", [original]);
	const second = recoveryDraft("Config.luau", "other snapshot", [original,first.id]);
	for (const d of [first,second]) {
		assert.match(d.id, /^untitled:\/Config .*\.luau$/);
		assert.equal(d.dirty,true);
		assert.notEqual(d.version,1);
	}
	assert.notEqual(first.id,second.id);
	assert.equal(first.text, "");
	assert.equal(second.text, "other snapshot");
	assert.deepEqual(savedLayout([original,first.id,second.id],first.id,original,true).tabs,[original]);
});

test("file paths round trip at filesystem roots", () => {
	for (const root of ["/", "C:\\", "C:/"]) {
		const file = root + "notes.txt";
		assert.equal(parent(file), root);
		assert.equal(join(root, "notes.txt"), file);
	}
});

test("invalid stored preferences recover independently; invalid imports are rejected", () => {
	const broken = {
		scale: 0,
		bgImage: null,
		customThemes: [null],
		keys: { open: 13 },
		autoSave: "always",
		indent: 2,
		unknown: 1,
	};
	const recovered = migratePrefs(broken, "Desktop");
	assert.deepEqual(recovered, { ...defaults, indent: 2 });
	for (const bad of [
		null,
		[],
		{},
		{ unknown: true },
		{ scale: 0 },
		{ customThemes: [null] },
		{ autoSave: "always" },
		{ keys: { open: "Ctrl+S" } },
		{ keys: { save: "Ctrl+M" } },
		{ keys: { save: "Ctrl+NotARealKey" } },
	]) {
		assert.throws(() => importPrefs(JSON.stringify(bad), recovered));
	}
	assert.deepEqual(importPrefs('{"size":12.37}', recovered), {
		...recovered,
		size: 12.37,
	});
	assert.equal(shortcutError(defaults.keys, "open", "Ctrl+F2"), "");
});

test("imported themes are distinct from built-ins and survive settings round trips", () => {
	const custom = parseThemeExtension(
		JSON.stringify({
			id: "Falcon",
			name: "Dusk",
			accent: "#123",
			bg: "#112233ff",
			holiday: "unknown",
		}),
	);
	assert.notEqual(custom.id, "Falcon");
	assert.equal(custom.accent, "#112233");
	assert.equal(custom.bg, "#112233");
	assert.equal(custom.holiday, undefined);
	assert.equal(themeFor("Falcon", [custom]).name, "Alabaster");
	const prefs = {
		...defaults,
		theme: custom.id,
		customThemes: [custom],
		size: 12.37,
		lineNumberMode: "relative",
	};
	assert.deepEqual(importPrefs(JSON.stringify(prefs), defaults), prefs);
});
