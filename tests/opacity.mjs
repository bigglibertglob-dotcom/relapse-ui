import test from "node:test";
import assert from "node:assert/strict";
import {
	defaults,
	glassModePatch,
	glassState,
	importPrefs,
	migratePrefs,
	transparency,
} from "../src/state.ts";
import { surface, themes } from "../src/themes.ts";

const select = (p, mode) => ({ ...p, ...glassModePatch(p, mode) });

test("glass modes open a solid window without coupling desktop frost to menus", () => {
	const saved = migratePrefs(
		{ bgMode: "none", opacity: 55, blur: 23 },
		"Desktop",
	);
	assert.equal(glassState(saved).mode, "solid");
	const clear = select(saved, "transparent");
	assert.ok(clear.surfaceOpacity < 100);
	assert.equal(glassState(clear).desktop, true);
	assert.equal(glassState(clear).nativeFrost, false);
	assert.equal(clear.blur, 23);
	const frosted = select({ ...clear, surfaceOpacity: 62, blur: 0 }, "frosted");
	assert.equal(frosted.surfaceOpacity, 62);
	assert.equal(frosted.opacity, 55);
	assert.equal(frosted.blur, 0);
	assert.equal(glassState(frosted).nativeFrost, true);
	for (const theme of themes) {
		const p = migratePrefs({ ...frosted, theme: theme.id }, "Desktop");
		assert.equal(glassState(p).nativeFrost, true, theme.name);
		assert.equal(glassState(select(p, "solid")).desktop, false);
	}
});

test("old preferences preserve clear glass; performance mode temporarily pauses frost", () => {
	const legacy = { bgMode: "desktop", surfaceOpacity: 70, blur: 0 };
	const restored = importPrefs(JSON.stringify(legacy), defaults);
	assert.equal(glassState(restored).mode, "transparent");
	const menu = importPrefs('{"blur":18}', restored);
	assert.equal(glassState(menu).mode, "transparent");
	const paused = { ...select(menu, "frosted"), perfMode: true };
	assert.equal(glassState(paused).nativeFrost, false);
	assert.equal(glassState(paused).desktop, true);
	assert.equal(glassState({ ...paused, perfMode: false }).nativeFrost, true);
});

test("wallpaper frost softens the selected source without exposing the desktop", () => {
	for (const bgMode of ["preset", "holiday", "image"]) {
		const p = { ...defaults, bgMode, bgImage: "data:image/png;base64,abc" };
		const frosted = select(p, "frosted");
		assert.ok(frosted.bgBlur > 0);
		assert.equal(glassState(frosted).mode, "frosted");
		assert.equal(glassState(frosted).nativeFrost, false);
		const solid = select(frosted, "solid");
		assert.equal(glassState(solid).mode, "solid");
		const clear = select(solid, "transparent");
		assert.equal(clear.bgMode, bgMode);
		assert.equal(clear.bgBlur, 0);
		assert.equal(glassState(clear).desktop, false);
	}
	const empty = { ...defaults, bgMode: "image" };
	assert.equal(glassState(select(empty, "frosted")).nativeFrost, true);
});

test("unpainted pixels in a live scene transmit the chosen amount of desktop light", () => {
	const live = themes.find((t) => t.scene);
	for (const opacity of [15, 55, 76, 99, 100]) {
		const tokens = surface(live, live.accent, {
			hasBackdrop: true,
			live: true,
			surfaceOpacity: opacity,
		});
		const panel = parseFloat(tokens["--surface-alpha"]) / 100;
		const backing = parseInt(tokens["--live-base"].slice(7), 16) / 255;
		const transmitted = (1 - backing) * (1 - panel);
		assert.ok(Math.abs(transmitted - (1 - opacity / 100)) < 1 / 255);
		assert.ok(panel < 1, "the scene itself stays visible in Solid mode");
	}
});

test("restoring full opacity turns desktop glass off, including after restart", () => {
	const glass = transparency({ bgMode: "none" }, 80);
	assert.equal(glass.bgMode, "desktop");
	const restored = transparency(glass, 100);
	assert.deepEqual(restored, { bgMode: "none", surfaceOpacity: 100 });
	assert.equal(
		migratePrefs({ bgMode: "desktop", surfaceOpacity: 100 }, "").bgMode,
		"none",
	);
	assert.equal(
		migratePrefs({ bgMode: "none", surfaceOpacity: 84 }, "").surfaceOpacity,
		100,
	);
});

test("opaque surfaces do not leak desktop color through window edges", () => {
	for (const theme of themes) {
		for (const options of [
			{ hasBackdrop: true, surfaceOpacity: 100 },
			{ hasBackdrop: false, surfaceOpacity: 84 },
		]) {
			const tokens = surface(theme, theme.accent, options);
			assert.equal(tokens["--bg-surface"], theme.bg);
			assert.equal(tokens["--bar-surface"], theme.bar);
			assert.equal(tokens["--panel-surface"], theme.panel);
		}
		const translucent = surface(theme, theme.accent, {
			hasBackdrop: true,
			surfaceOpacity: 80,
		});
		assert.equal(translucent["--surface-alpha"], "80%");
		assert.equal(translucent["--bar-alpha"], "76%");
	}
});
