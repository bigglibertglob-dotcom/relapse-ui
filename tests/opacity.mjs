import test from "node:test";
import assert from "node:assert/strict";
import { migratePrefs, transparency } from "../src/state.ts";
import { surface, themes } from "../src/themes.ts";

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
