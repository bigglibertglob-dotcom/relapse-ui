import test from "node:test";
import assert from "node:assert/strict";
import {
	warnings,
	base,
	parent,
	join,
	valid,
	combo,
	shortcuts,
	defaults,
	migratePrefs,
} from "../src/state.ts";
import { parseThemeExtension, themes, hexWithAlpha } from "../src/themes.ts";
import {
	formatLuau,
	stripLuauComments,
	analyzeLuau,
	toRawGithubUrl,
	onlineScripts,
	robloxSnippets,
} from "../src/plugins.ts";
import {
	age,
	mergeItems,
	parsePage,
	scriptFilename,
} from "../src/scripts.ts";

test("Windows and Unix paths", () => {
	for (const dir of ["C:\\Games\\Scripts", "/tmp/Scripts"]) {
		const id = join(dir, "a.luau");
		assert.equal(base(id), "a.luau");
		assert.equal(parent(id), dir);
	}
});

test("new entries stay inside their parent", () => {
	for (const invalid of ["", "..", "a/b", "a\\b", "a:", "a."])
		assert.equal(valid(invalid), false);
	assert.ok(valid("My script.luau"));
});

test("scheduler warnings have line numbers", () => {
	const issues = warnings(
		"-- wait()\ntask.wait()\n   wait(2)\nlocal x = delay(1, f)",
	);
	assert.deepEqual(
		issues.map((i) => [i.line, i.col]),
		[
			[3, 4],
			[4, 11],
		],
	);
});

test("key normalization and unique defaults", () => {
	assert.equal(combo({ key: "s", metaKey: true, shiftKey: true }), shortcuts.as);
	assert.equal(combo({ key: "+", ctrlKey: true, shiftKey: true }), shortcuts.zoomIn);
	assert.equal(combo({ key: "+", metaKey: true }), shortcuts.zoomIn);
	assert.equal(
		new Set(Object.values(shortcuts)).size,
		Object.keys(shortcuts).length,
	);
});

test("editor font defaults and migration", () => {
	assert.equal(defaults.font, "Liberation Mono");
	assert.equal(defaults.size, 11.92);
	assert.equal(defaults.lineHeight, 18);
	assert.equal(defaults.italicComments, true);
	const migrated = migratePrefs({ numbers: false, size: 11.92 }, "Browser");
	assert.equal(migrated.lineNumberMode, "off");
	assert.equal(migrated.launch, "Browser");
});

test("themes, holiday themes, and theme extension import", () => {
	assert.ok(themes.length >= 16);
	assert.ok(themes.some((t) => t.category === "holiday"));
	assert.equal(hexWithAlpha("#ffffff", 50), "#ffffff80");
	const ext = parseThemeExtension(
		JSON.stringify({
			name: "Neon Test",
			type: "dark",
			colors: { "editor.background": "#11121a", focusBorder: "#ff44aa" },
		}),
	);
	assert.equal(ext.name, "Neon Test");
	assert.equal(ext.bg, "#11121a");
	assert.equal(ext.accent, "#ff44aa");
});

test("Luau formatter, comment stripper, analyzer, and GitHub raw conversion", () => {
	const formatted = formatLuau("if ok then\nprint(1)\nend", 4);
	assert.equal(formatted, "if ok then\n    print(1)\nend");
	const stripped = stripLuauComments(
		'--!strict\n-- remove me\nlocal s = "-- keep"\nprint(s) -- end',
	);
	assert.ok(stripped.includes("--!strict"));
	assert.ok(stripped.includes('"-- keep"'));
	assert.ok(!stripped.includes("remove me"));
	const stats = analyzeLuau('local P = game:GetService("Players")\nlocal function f() end');
	assert.equal(stats.functions, 1);
	assert.deepEqual(stats.services, ["Players"]);
	assert.equal(
		toRawGithubUrl("https://github.com/a/b/blob/main/src/init.luau"),
		"https://raw.githubusercontent.com/a/b/main/src/init.luau",
	);
});

test("formatter leaves long strings alone and handles Luau blocks", () => {
	const keep = 'local s = [[\n  a\n\n\n\n    -- b  \nend]]\nprint(s)';
	assert.equal(formatLuau(keep), keep);
	const level = "local s = [==[\n ]] if x then\n]==]\nprint(1)";
	assert.equal(formatLuau(level), level);
	assert.equal(
		formatLuau("a:Connect(function()\nfoo({\nb = 1,\n})\nend)\nprint(1)"),
		"a:Connect(function()\n    foo({\n        b = 1,\n    })\nend)\nprint(1)",
	);
	assert.equal(
		formatLuau("local v = if a then 1 else 2\nprint(v)"),
		"local v = if a then 1 else 2\nprint(v)",
	);
	assert.equal(
		formatLuau("if a then\nif b then\nx()\nelseif c then\ny()\nelse\nz()\nend\nend"),
		"if a then\n    if b then\n        x()\n    elseif c then\n        y()\n    else\n        z()\n    end\nend",
	);
	assert.equal(
		formatLuau("if a then x() elseif b then y() end\nrepeat\nz()\nuntil q\nprint(1)"),
		"if a then x() elseif b then y() end\nrepeat\n    z()\nuntil q\nprint(1)",
	);
	assert.equal(
		formatLuau("local t = f(1,\n2)\nlocal u = t[1] -- then do\nprint(u)"),
		"local t = f(1,\n    2)\nlocal u = t[1] -- then do\nprint(u)",
	);
	for (const { code } of [...onlineScripts, ...robloxSnippets])
		assert.equal(formatLuau(formatLuau(code)), formatLuau(code));
	for (const script of onlineScripts)
		assert.equal(formatLuau(script.code), script.code, script.title);
});

test("comment stripper keeps long strings and directives", () => {
	const text = "local s = [[ -- keep\n\n\n\nme ]]";
	assert.equal(stripLuauComments(text), text);
	assert.equal(
		stripLuauComments("--!strict\nlocal a = 1 --[==[ x ]] y ]==] + 2\n-- z"),
		"--!strict\nlocal a = 1  + 2\n",
	);
	assert.equal(stripLuauComments("print('$&')--x"), "print('$&')");
});

test("ScriptBlox and Rscripts responses", () => {
	const box = parsePage("scriptblox", {
		result: {
			totalPages: 4,
			scripts: [
				{
					_id: "1",
					title: "Camera",
					game: { name: "Skyline", imageUrl: "/images/g.png" },
					image: "/images/thumbnail-pending.webp",
					verified: true,
					views: 12,
				},
				{ title: "No ID" },
			],
		},
	});
	assert.equal(box.pages, 4);
	assert.equal(box.items.length, 1);
	assert.equal(box.items[0].game, "Skyline");
	assert.equal(box.items[0].icon, "https://scriptblox.com/images/g.png");
	assert.deepEqual(box.items[0].badges, ["Verified"]);
	const rs = parsePage("rscripts", {
		info: { maxPages: 9 },
		scripts: [
			{ _id: "2", title: "Lap", game: null, image: "javascript:x", keySystem: true },
		],
	});
	assert.equal(rs.items[0].game, "Any game");
	assert.equal(rs.items[0].icon, "");
	assert.deepEqual(rs.items[0].badges, ["Key"]);
	assert.throws(() => parsePage("rscripts", { error: "x" }));
	assert.equal(mergeItems(box.items, [...box.items, ...rs.items]).length, 2);
	assert.equal(scriptFilename("[🎄] Fly | ESP!"), "Fly-ESP.luau");
	assert.equal(scriptFilename("🎄"), "script.luau");
	const now = Date.parse("2026-12-27T12:00:00Z");
	assert.equal(age("2026-12-26T06:00:00Z", now), "Yesterday");
	assert.equal(age("", now), "");
});

test("clear panels show the desktop unless a background is set", async () => {
	const { transparency } = await import("../src/state.ts");
	assert.equal(migratePrefs({ surfaceOpacity: 35 }, "").bgMode, "desktop");
	assert.equal(migratePrefs({}, "").bgMode, "none");
	assert.deepEqual(transparency({ bgMode: "image" }, 60), {
		surfaceOpacity: 60,
	});
	const aurora = { bgMode: "preset", bgPreset: "aurora", surfaceOpacity: 35 };
	assert.equal(migratePrefs(aurora, "").bgMode, "desktop");
	assert.equal(
		migratePrefs({ ...aurora, seeThrough: true }, "").bgMode,
		"preset",
	);
});
