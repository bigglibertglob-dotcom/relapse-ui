import assert from "node:assert/strict";
import test from "node:test";
import { symbolsIn, memberSuggestions } from "../src/luauTools.ts";
import {
	locationResolver,
	consoleText,
	visibleLogs,
} from "../src/consoleTools.ts";

test("symbol search indexes declarations without indexing strings or comments", () => {
	const input = [
		"local LIMIT, count = 4, 0",
		"--[=[",
		"function fake()",
		"]=]",
		"local doc = [[",
		"local fake = 2",
		"]]",
		'local s = "function hello()"',
		"export type Point = { x: number }",
		"  local function work<T>(v: T)",
		"    function module:draw() end",
		"    mod.save = function() end",
		"end",
	].join("\r\n");
	const found = symbolsIn(input);
	assert.deepEqual(
		found.map(({ name, kind, line }) => [name, kind, line]),
		[
			["LIMIT", "Constant", 1],
			["count", "Variable", 1],
			["doc", "Variable", 5],
			["s", "Variable", 8],
			["Point", "Class", 9],
			["work", "Function", 10],
			["module:draw", "Method", 11],
			["mod.save", "Method", 12],
		],
	);
	for (const s of found)
		assert.equal(
			input
				.split("\n")
				[s.line - 1].slice(s.column - 1, s.column - 1 + s.name.length),
			s.name,
		);
});

test("member suggestions use the receiver and provide insertion text and documentation", () => {
	for (const [prefix, name] of [
		["local s = game:", "GetService"],
		["Players.PlayerAdded:", "Connect"],
		["task.", "wait"],
		["table.", "sort"],
		["Vector3.", "new"],
		["part:", "GetChildren"],
	]) {
		const entry = memberSuggestions(prefix).find((m) => m[0] === name);
		assert.ok(entry && entry[1] && entry[2].startsWith(name + "(") && entry[3]);
	}
	assert.deepEqual(memberSuggestions("local variable = "), []);
	assert.ok(!memberSuggestions("math.").some((item) => item[0] === "wait"));
});

test("console links require unambiguous open tabs and positive positions", () => {
	const resolve = locationResolver([
		"Starter/Game.luau",
		"/tmp/Other.lua",
		"C:\\Code\\Other.lua",
		"/tmp/file.txt",
		"untitled:/New file.txt",
	]);
	assert.deepEqual(resolve("Game.luau:10:4: failed"), {
		id: "Starter/Game.luau",
		label: "Game.luau:10:4",
		line: 10,
		col: 4,
	});
	assert.equal(resolve('[string "Game.luau"]:7: error').line, 7);
	assert.equal(resolve("New file.txt (4,9) bad line").col, 9);
	assert.equal(resolve("New file.txt:1").id, "untitled:/New file.txt");
	assert.equal(resolve("C:\\Code\\Other.lua:21").id, "C:\\Code\\Other.lua");
	assert.equal(resolve("Other.lua:3"), undefined);
	assert.equal(resolve("Missing.lua:3"), undefined);
	assert.equal(resolve("OtherGame.luau:5"), undefined);
	assert.equal(resolve("wrong/path/Game.luau:3"), undefined);
	assert.equal(resolve("Game.luau:0"), undefined);
	assert.equal(resolve("Game.luau:1:0"), undefined);
});
test("source and text filters intersect with severity, and export respects timestamps", () => {
	const logs = [
		{
			id: 1,
			time: "09:00",
			source: "Editor",
			kind: "Info",
			msg: "Opened file",
		},
		{
			id: 2,
			time: "09:01",
			source: "Editor",
			kind: "Warning",
			msg: "Missing file",
		},
		{
			id: 3,
			time: "09:02",
			source: "Workspace",
			kind: "Info",
			msg: "Opened project",
		},
		{
			id: 4,
			time: "09:03",
			source: "Workspace",
			kind: "Error",
			msg: "Something failed",
		},
	];
	assert.deepEqual(visibleLogs(logs, "Output", "", ""), logs);
	const filtered = visibleLogs(logs, "Output", "Editor", "opened");
	assert.deepEqual(filtered, [logs[0]]);
	assert.deepEqual(visibleLogs(logs, "Warnings", "", "file"), [logs[1]]);
	assert.deepEqual(visibleLogs(logs, "Errors", "Editor", ""), []);
	assert.deepEqual(visibleLogs(logs, "Problems", "", ""), []);
	assert.equal(
		consoleText(filtered, [], "demo", false),
		"INFO Editor: Opened file",
	);
	assert.equal(
		consoleText(
			filtered,
			[{ line: 3, col: 4, error: true, message: "Expected end" }],
			"demo.lua",
			true,
		),
		"09:00 INFO Editor: Opened file\ndemo.lua (3,4) ERR Expected end",
	);
});

import { joinPlace } from "../src/accounts.ts";
test("account joins accept place IDs and Roblox game links without forwarding arbitrary URLs", () => {
	assert.equal(joinPlace("  "), undefined);
	assert.equal(joinPlace(" 123 "), "123");
	assert.equal(
		joinPlace("https://www.roblox.com/games/123/Game?foo=bar"),
		"123",
	);
	assert.equal(joinPlace("https://roblox.com/en-us/games/456"), "456");
	for (const text of [
		"0",
		"-1",
		"12x",
		"https://roblox.com.example.com/games/1",
		"9223372036854775808",
	])
		assert.throws(() => joinPlace(text));
});
