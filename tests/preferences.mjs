import assert from "node:assert/strict";
import test from "node:test";
import {
	applyProfile,
	defaults,
	editorProfile,
	importPrefs,
	migratePrefs,
} from "../src/state.ts";
import { parseThemeExtension } from "../src/themes.ts";

const stored = (value) => JSON.parse(JSON.stringify(value));
const startup = (raw) => migratePrefs(raw, "Desktop");
const customTheme = (id, accent = "#357abc") =>
	parseThemeExtension(JSON.stringify({ id, name: id, accent }));

test("a built-in profile restores editor choices without replacing the live split or theme library", () => {
	const choices = {
		theme: "Nord",
		accent: "#456abc",
		bgMode: "preset",
		bgPreset: "sunset",
		surfaceOpacity: 82,
		font: "Fira Code",
		size: 14.25,
		wrap: true,
		sidebar: false,
		tabMotion: "expressive",
		keys: { ...defaults.keys, save: "Ctrl+F2" },
	};
	const profile = editorProfile({
		...defaults,
		...choices,
		customThemes: [customTheme("Unused")],
	});
	assert.equal(Object.hasOwn(profile, "split"), false);
	assert.deepEqual(profile.customThemes, []);

	const local = customTheme("Local");
	const current = {
		...defaults,
		split: true,
		theme: local.id,
		customThemes: [local],
	};
	const patch = applyProfile(current, stored(profile));
	assert.equal(Object.hasOwn(patch, "split"), false);
	assert.deepEqual({ ...current, ...patch }, { ...current, ...choices });
});

test("a snapshot keeps its original shortcut and theme when live preferences change", () => {
	const active = customTheme("Ink");
	const live = {
		...defaults,
		keys: { ...defaults.keys, save: "Ctrl+F2" },
		theme: active.id,
		customThemes: [active],
	};
	const original = structuredClone(active);
	const profile = editorProfile(live);
	live.keys.save = "Ctrl+F3";
	active.name = "Revised";
	active.tokens[0] = "abcdef";
	assert.deepEqual(
		{ save: profile.keys.save, theme: profile.customThemes[0] },
		{ save: "Ctrl+F2", theme: original },
	);
});

test("a profile carries only its active custom theme and installs or replaces it by ID", () => {
	const active = customTheme("Ink");
	const profile = editorProfile({
		...defaults,
		theme: active.id,
		customThemes: [customTheme("Unused"), active],
	});
	assert.deepEqual(profile.customThemes, [active]);

	const local = customTheme("Local");
	for (const library of [[local], [local, customTheme("Ink", "#ffeeaa")]]) {
		const current = { ...defaults, customThemes: library };
		const before = structuredClone(library);
		const patch = applyProfile(current, stored(profile));
		assert.equal(patch.theme, active.id);
		assert.deepEqual(patch.customThemes, [local, active]);
		assert.deepEqual(current.customThemes, before);
	}
});

test("applying a partial profile preserves omitted choices and ignores a saved split", () => {
	const current = {
		...defaults,
		split: true,
		tabMotion: "smooth",
		keys: { ...defaults.keys, open: "Ctrl+F3" },
	};
	const patch = applyProfile(current, {
		sidebar: false,
		split: false,
		keys: { save: "Ctrl+F2" },
	});
	assert.deepEqual(
		{ ...current, ...patch },
		{
			...current,
			sidebar: false,
			keys: { ...current.keys, save: "Ctrl+F2" },
		},
	);
});

test("invalid profile fields reject the entire change without altering current preferences", () => {
	const local = customTheme("Local");
	const current = { ...defaults, theme: local.id, customThemes: [local] };
	const before = structuredClone(current);
	for (const invalid of [
		{ theme: "Missing" },
		{ customThemes: [local, local] },
		{ keys: { open: "Ctrl+S" } },
		{ tabMotion: "bouncy" },
	]) {
		assert.throws(
			() => applyProfile(current, { size: 17, ...invalid }),
			/Invalid setting/,
		);
		assert.deepEqual(current, before);
	}
});

test("fresh and damaged settings use subtle tab motion", () => {
	for (const raw of [null, {}, { tabMotion: "bouncy" }]) {
		const prefs = startup(raw);
		assert.equal(prefs.tabMotion, "subtle");
	}
});

test("old startup pages are ignored without losing workspace or motion preferences", () => {
	for (const start of ["Editor", "Online", "Home"]) {
		const legacy = {
			start,
			size: 13.5,
			motion: false,
			restore: true,
			tabMotion: "smooth",
		};
		const expected = {
			...defaults,
			size: 13.5,
			motion: false,
			animPreset: "off",
			tabMotion: "smooth",
		};
		assert.deepEqual(startup(legacy), expected);
		assert.deepEqual(importPrefs(JSON.stringify(legacy), defaults), expected);
		assert.deepEqual(
			{ ...defaults, ...applyProfile(defaults, legacy) },
			expected,
		);
	}
});

test("each tab motion choice survives import and restart independently of global motion", () => {
	for (const tabMotion of ["off", "subtle", "smooth", "expressive"]) {
		const raw = JSON.stringify({ tabMotion });
		const prefs = startup(stored(importPrefs(raw, defaults)));
		assert.equal(prefs.tabMotion, tabMotion);
		assert.equal(prefs.motion, true);
	}
});

test("turning global motion off and back on preserves the chosen tab animation", () => {
	const disabled = startup({ animPreset: "off", tabMotion: "expressive" });
	assert.equal(disabled.motion, false);
	assert.equal(disabled.tabMotion, "expressive");
	const enabled = importPrefs('{"animPreset":"snappy"}', stored(disabled));
	assert.equal(enabled.motion, true);
	assert.equal(enabled.tabMotion, "expressive");
});
