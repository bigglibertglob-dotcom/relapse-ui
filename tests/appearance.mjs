import assert from "node:assert/strict";
import test from "node:test";
import {
	defaults,
	editorProfile,
	importPrefs,
	migratePrefs,
} from "../src/state.ts";
import {
	parseThemeExtension,
	scenes,
	themeFor,
	themes,
	themeSections,
} from "../src/themes.ts";

test("pickers separate all built-ins into four non-overlapping categories", () => {
	const groups = themeSections(themes);
	assert.deepEqual(
		groups.map((group) => group.title),
		["Dark", "Light", "Holidays", "Live themes"],
	);
	assert.deepEqual(
		groups.map((group) => group.themes.length),
		[26, 4, 6, 13],
	);
	assert.deepEqual(
		groups.flatMap((group) => group.themes.map((t) => t.id)).sort(),
		themes.map((t) => t.id).sort(),
	);
	for (const group of groups) {
		assert.ok(group.themes.every((t) => t.category === group.id));
	}
});

test("custom and imported theme results are grouped by appearance, including seasonal light palettes", () => {
	const custom = ["Studio", "Falcon", "WinterFrost", "LiveAurora"].map((id) =>
		parseThemeExtension(JSON.stringify(themeFor(id))),
	);
	const groups = themeSections(custom);
	assert.deepEqual(
		groups.map((group) => group.themes),
		custom.map((t) => [t]),
	);
	assert.ok(custom.every((t) => t.category === "custom"));
});

test("Live gallery and quick picker include one working palette per scene", () => {
	const live = themeSections(themes).find(
		(group) => group.id === "live",
	).themes;
	assert.deepEqual(
		live.map((theme) => theme.scene),
		[...scenes],
	);
	assert.equal(new Set(themes.map((t) => t.id)).size, themes.length);
	for (const theme of live) {
		assert.equal(themeFor(theme.id), theme);
		for (const token of theme.tokens) assert.match(token, /^[a-f0-9]{6}$/i);
		assert.equal(parseThemeExtension(JSON.stringify(theme)).scene, theme.scene);
	}
	assert.equal(themeFor(defaults.theme).accent, defaults.accent);
});

test("layout and effects survive settings backup and profile snapshots", () => {
	const patch = {
		sidebarSide: "right",
		statusBar: false,
		tabClose: "hidden",
		tabWidth: 220,
		menuBar: false,
		shortcutHints: false,
		grainStrength: 50,
		filmGrain: false,
		liveStrength: 28,
		liveEffects: false,
		theme: "LiveAurora",
	};
	const p = importPrefs(JSON.stringify(patch), defaults);
	const restored = migratePrefs(
		JSON.parse(JSON.stringify(editorProfile(p))),
		"Desktop",
	);
	for (const [key, value] of Object.entries(patch))
		assert.equal(restored[key], value);
});

test("invalid appearance choices are rejected on import and recovered at startup", () => {
	for (const [key, value] of Object.entries({
		sidebarSide: "up",
		tabClose: "no",
		grainStrength: 150,
		liveStrength: -1,
		tabWidth: 4,
		shortcutHints: 3,
	})) {
		assert.throws(
			() => importPrefs(JSON.stringify({ [key]: value }), defaults),
			/Invalid setting/,
		);
		assert.equal(migratePrefs({ [key]: value }, "Desktop")[key], defaults[key]);
	}
});

test("custom syntax colors round-trip, invalid scene and colors fall back", () => {
	const colors = {
		selection: "#3388cc",
		types: "#abff33",
		constants: "#ee4499",
		properties: "#fedcba",
	};
	const theme = parseThemeExtension(
		JSON.stringify({ ...themeFor("LiveLattice"), ...colors }),
	);
	const next = importPrefs(
		JSON.stringify({ theme: theme.id, customThemes: [theme] }),
		defaults,
	);
	assert.deepEqual(next.customThemes[0], theme);
	for (const [key, value] of Object.entries(colors))
		assert.equal(theme[key], value);
	const bad = parseThemeExtension(
		JSON.stringify({ ...theme, scene: "unknown", selection: "bad" }),
	);
	assert.equal(bad.scene, undefined);
	assert.equal(bad.selection, undefined);
});
