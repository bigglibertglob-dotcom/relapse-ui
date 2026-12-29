import * as m from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/editor/editor.all";
import "monaco-editor/esm/vs/editor/standalone/browser/quickAccess/standaloneGotoLineQuickAccess.js";
import "monaco-editor/esm/vs/editor/standalone/browser/quickAccess/standaloneGotoSymbolQuickAccess.js";
import { memberSuggestions, symbolsIn } from "./luauTools";
import Worker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import { memo, useEffect, useRef, useState } from "react";
import type { Doc, Issue, Prefs } from "./state";
import { accentInk, hexWithAlpha, type ThemeDef } from "./themes";

Object.assign(self, { MonacoEnvironment: { getWorker: () => new Worker() } });

m.languages.register({ id: "luau" });
m.languages.setLanguageConfiguration("luau", {
	comments: { lineComment: "--", blockComment: ["--[[", "]]"] },
	brackets: [
		["(", ")"],
		["[", "]"],
		["{", "}"],
	],
	autoClosingPairs: ["()", "[]", "{}", '""', "''", "``"].map((pair) => ({
		open: pair[0],
		close: pair[1],
	})),
	indentationRules: {
		increaseIndentPattern:
			/\b(then|do|repeat|else)\s*$|\bfunction\b.*\)\s*$|\{\s*$/,
		decreaseIndentPattern: /^\s*(end|else|elseif|until|\})/,
	},
});

m.languages.setMonarchTokensProvider("luau", {
	keywords:
		"and break continue do else elseif end export false for function if in local nil not or repeat return then true type typeof until while".split(
			" ",
		),
	tokenizer: {
		root: [
			[/--\[\[/, "comment", "@comment"],
			[/--.*/, "comment"],
			[/\[\[/, "string", "@long"],
			[/"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`[^`]*`?/, "string"],
			[/0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?/, "number"],
			[/(\.)([a-zA-Z_]\w*)(?=\s*\()/, ["delimiter", "callable"]],
			[/(\.)([a-zA-Z_]\w*)/, ["delimiter", "property"]],
			[/\b[A-Z][A-Z_0-9]+\b/, "constant"],
			[
				/\b(?:number|string|boolean|any|never|unknown|Vector[23]|CFrame|UDim2|Color3|Instance|Player|Model)\b/,
				"type",
			],
			[
				/[a-zA-Z_]\w*(?=\s*\()/,
				{ cases: { "@keywords": "keyword", "@default": "callable" } },
			],
			[
				/\b(game|task|workspace|script|math|os|table|string|number|boolean|buffer|Instance|Vector3|Vector2|CFrame|Color3|UDim2|Enum|Player|Model|TweenInfo|RaycastParams)\b/,
				"builtin",
			],
			[
				/[a-zA-Z_]\w*/,
				{ cases: { "@keywords": "keyword", "@default": "identifier" } },
			],
			[/[{}()[\]]/, "@brackets"],
			[/[=+*-/]+/, "operator"],
		],
		comment: [
			[/\]\]/, "comment", "@pop"],
			[/./, "comment"],
		],
		long: [
			[/\]\]/, "string", "@pop"],
			[/./, "string"],
		],
	},
});

const snippets: Record<string, string> = {
	GetService: 'GetService("${1:Players}")',
	WaitForChild: 'WaitForChild("${1:Name}")',
	FindFirstChild: 'FindFirstChild("${1:Name}")',
	Connect: "Connect(function(${1:player})\n\t$0\nend)",
	print: "print($0)",
	require: "require($0)",
	function: "function ${1:name}(${2:args})\n\t$0\nend",
	for: "for ${1:i}, ${2:value} in ${3:items} do\n\t$0\nend",
	if: "if ${1:condition} then\n\t$0\nend",
	warn: "warn($0)",
	pcall: "local ok, err = pcall(function()\n\t$0\nend)",
};

m.languages.registerDocumentSymbolProvider("luau", {
	provideDocumentSymbols(model) {
		if (model.getValueLength() > 500000) return [];
		return symbolsIn(model.getValue()).map(({ name, kind, line, column }) => {
			const range = new m.Range(line, column, line, column + name.length);
			return {
				name,
				detail: kind === "Class" ? "type" : kind.toLowerCase(),
				kind: m.languages.SymbolKind[kind],
				tags: [],
				range,
				selectionRange: range,
			};
		});
	},
});

m.languages.registerCompletionItemProvider("luau", {
	triggerCharacters: [":", "."],
	provideCompletionItems(model, pos) {
		const word = model.getWordUntilPosition(pos);
		const row = model.getLineContent(pos.lineNumber);
		const members = memberSuggestions(row.slice(0, word.startColumn - 1));
		const range = new m.Range(
			pos.lineNumber,
			word.startColumn,
			pos.lineNumber,
			model.getWordAtPosition(pos)?.endColumn ?? pos.column,
		);
		if (members.length)
			return {
				suggestions: members.map(
					([label, signature, snippet, documentation], index) => ({
						label,
						detail: label + signature,
						documentation,
						kind: m.languages.CompletionItemKind.Method,
						insertText: /^\s*\(/.test(row.slice(range.endColumn - 1))
							? label
							: snippet,
						insertTextRules:
							m.languages.CompletionItemInsertTextRule.InsertAsSnippet,
						sortText: String(index).padStart(2, "0"),
						range,
					}),
				),
			};
		return {
			suggestions: [
				...Object.keys(snippets),
				..."local return end then else elseif game workspace task script Players PlayerAdded PlayerRemoving ReplicatedStorage RunService TweenService UserInputService DataStoreService HttpService CollectionService UserId CharacterAdded Vector3 CFrame Instance Color3 UDim2 Enum".split(
					" ",
				),
			].map((label) => ({
				label,
				kind: snippets[label]
					? m.languages.CompletionItemKind.Snippet
					: m.languages.CompletionItemKind.Text,
				insertText: snippets[label] || label,
				insertTextRules:
					m.languages.CompletionItemInsertTextRule.InsertAsSnippet,
				range,
			})),
		};
	},
});

if (typeof document !== "undefined" && document.fonts?.ready) {
	document.fonts.ready.then(() => {
		m.editor.remeasureFonts();
	});
}

function applyMonacoTheme(
	theme: ThemeDef,
	accent: string,
	italicComments: boolean,
	syntaxMode: string,
	transparentCanvas: boolean,
	contrast: boolean,
) {
	const light = !!theme.light;
	const ink = accentInk(theme, accent);
	const colors = [
		...theme.tokens,
		theme.types?.slice(1) ?? theme.tokens[3],
		theme.properties?.slice(1) ?? theme.tokens[6],
		theme.constants?.slice(1) ?? theme.tokens[4],
	];
	const bg = transparentCanvas ? "#00000000" : theme.bg;
	const lineHighlight = transparentCanvas
		? hexWithAlpha(theme.hover, 42)
		: hexWithAlpha(theme.hover, light ? 65 : 72);

	m.editor.defineTheme("strata-live", {
		base: light ? "vs" : "vs-dark",
		inherit: true,
		rules:
			syntaxMode === "Monaco"
				? [
						{
							token: "comment",
							fontStyle: italicComments ? "italic" : "",
						},
					]
				: [
						"keyword",
						"callable",
						"string",
						"builtin",
						"number",
						"comment",
						"identifier",
						"type",
						"property",
						"constant",
					].map((token, i) => ({
						token,
						foreground: contrast && i === 5 ? theme.fg.slice(1) : colors[i],
						fontStyle: i === 5 && italicComments ? "italic" : "",
					})),
		colors: {
			focusBorder: contrast ? theme.fg : ink,
			"editor.background": bg,
			"editorGutter.background": bg,
			"editor.foreground": theme.fg,
			"editor.lineHighlightBackground": lineHighlight,
			"editor.lineHighlightBorder": "#00000000",
			"editorLineNumber.foreground": contrast ? theme.fg : theme.muted,
			"editorLineNumber.activeForeground": theme.fg,
			"editorIndentGuide.background1": contrast
				? theme.muted
				: hexWithAlpha(theme.edge, 75),
			"editorIndentGuide.activeBackground1": hexWithAlpha(accent, 65),
			"editor.selectionBackground": hexWithAlpha(
				theme.selection ?? accent,
				light ? 22 : 30,
			),
			"editor.inactiveSelectionBackground": hexWithAlpha(
				theme.selection ?? accent,
				14,
			),
			"editorCursor.foreground": ink,
			"editorWidget.background": theme.panel,
			"editorWidget.border": theme.edge,
			"quickInput.background": theme.panel,
			"quickInput.foreground": theme.fg,
			"quickInputList.focusBackground": theme.hover,
			"quickInputList.focusForeground": theme.bright ?? theme.fg,
			"input.background": theme.bg,
			"input.foreground": theme.fg,
			"input.border": theme.edge,
			"list.highlightForeground": ink,
			"editorSuggestWidget.background": theme.panel,
			"editorSuggestWidget.border": theme.edge,
			"editorSuggestWidget.selectedBackground": theme.hover,
			"editorSuggestWidget.highlightForeground": ink,
			"minimap.background": bg,
			"scrollbarSlider.background": hexWithAlpha(theme.muted, 24),
			"scrollbarSlider.hoverBackground": hexWithAlpha(theme.muted, 42),
			"scrollbarSlider.activeBackground": hexWithAlpha(accent, 55),
		},
	});
	m.editor.setTheme("strata-live");
}

const models = new Map<string, m.editor.ITextModel>();
const views = new WeakMap<m.editor.ITextModel, m.editor.ICodeEditorViewState>();

export function model(d: Doc) {
	let current = models.get(d.id);
	if (!current) {
		current = m.editor.createModel(
			d.text,
			d.id.toLowerCase().endsWith(".txt") ? "plaintext" : "luau",
		);
		models.set(d.id, current);
	}
	return current;
}

export function dispose(id: string) {
	models.get(id)?.dispose();
	models.delete(id);
}

export function replaceModelText(d: Doc, nextText: string) {
	const md = model(d);
	if (md.getValue() === nextText) return;
	md.pushStackElement();
	md.pushEditOperations(
		[],
		[{ range: md.getFullModelRange(), text: nextText }],
		() => null,
	);
	md.pushStackElement();
}

export function insertEditorText(
	ed: m.editor.IStandaloneCodeEditor | null,
	d: Doc,
	text: string,
) {
	const md = model(d);
	const sel = ed?.getSelection() ?? new m.Range(1, 1, 1, 1);
	md.pushStackElement();
	md.pushEditOperations(
		[],
		[{ range: sel, text, forceMoveMarkers: true }],
		() => null,
	);
	md.pushStackElement();
	ed?.focus();
}

export function markers(d: Doc, items: Issue[]) {
	const md = model(d);
	m.editor.setModelMarkers(
		md,
		"strata",
		items.map((item) => {
			const line = Math.max(1, Math.min(item.line, md.getLineCount()));
			const col = Math.max(1, Math.min(item.col, md.getLineMaxColumn(line)));
			return {
				startLineNumber: line,
				endLineNumber: line,
				startColumn: col,
				endColumn:
					md.getWordAtPosition({ lineNumber: line, column: col })?.endColumn ||
					col + 1,
				message: item.message,
				severity: item.error
					? m.MarkerSeverity.Error
					: m.MarkerSeverity.Warning,
			};
		}),
	);
}

type Props = {
	doc: Doc;
	p: Prefs;
	theme: ThemeDef;
	hasBackdrop: boolean;
	focus: (ed: m.editor.IStandaloneCodeEditor) => void;
	cursor: (s: string) => void;
	primary: boolean;
	selected: boolean;
	change: () => void;
	onBlurSave?: () => void;
};

function cursorLabel(editor: m.editor.IStandaloneCodeEditor) {
	const pos = editor.getPosition();
	if (!pos) return "";
	const sels = editor.getSelections() ?? [];
	const count = sels.reduce(
		(sum, sel) => sum + (editor.getModel()?.getValueLengthInRange(sel) ?? 0),
		0,
	);
	const extra = sels.length > 1 ? ` · ${sels.length} cursors` : "";
	return `Ln ${pos.lineNumber}, Col ${pos.column}${extra}${count ? " · " + count + " selected" : ""}`;
}

export const Editor = memo(function Editor(props: Props) {
	const ref = useRef<HTMLDivElement>(null),
		ed = useRef<m.editor.IStandaloneCodeEditor | null>(null),
		live = useRef(props);
	const [narrow, setNarrow] = useState(false);
	live.current = props;
	const { doc, p, theme, hasBackdrop, primary } = props;

	useEffect(() => {
		const editor = m.editor.create(ref.current!, {
			model: null,
			automaticLayout: true,
			occurrencesHighlight: "off",
			scrollBeyondLastLine: false,
			padding: { top: 10, bottom: 10 },
			lineNumbersMinChars: 3,
			lineDecorationsWidth: 14,
			folding: true,
			showFoldingControls: "mouseover",
			renderLineHighlight: "line",
			scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
			fixedOverflowWidgets: true,
			largeFileOptimizations: true,
		});
		ed.current = editor;
		editor.addCommand(
			m.KeyMod.CtrlCmd | m.KeyMod.Alt | m.KeyCode.KeyO,
			() => editor.getAction("editor.action.quickOutline")?.run(),
			"editorLangId == luau",
		);
		const reportCursor = () => live.current.cursor(cursorLabel(editor));
		editor.onDidFocusEditorText(() => {
			live.current.focus(editor);
			reportCursor();
		});
		editor.onDidBlurEditorText(() => {
			live.current.onBlurSave?.();
		});
		editor.onDidChangeCursorSelection(() => {
			reportCursor();
		});
		editor.onDidChangeModelContent(() => live.current.change());
		const resize = editor.onDidLayoutChange(({ width }) =>
			setNarrow(width < 480),
		);
		setNarrow(editor.getLayoutInfo().width < 480);
		return () => {
			resize.dispose();
			const md = editor.getModel();
			const state = editor.saveViewState();
			if (md && state) views.set(md, state);
			editor.dispose();
		};
	}, [primary]);

	useEffect(() => {
		const editor = ed.current!;
		const md = model(doc);
		editor.setModel(md);
		editor.restoreViewState(views.get(md) || null);
		live.current.cursor(cursorLabel(editor));
		if (live.current.selected && !ref.current?.closest("[inert]")) {
			editor.focus();
			live.current.focus(editor);
		}
		return () => {
			if (editor.getModel() !== md) return;
			const state = editor.saveViewState();
			if (state) views.set(md, state);
		};
	}, [doc.id, primary]);

	useEffect(() => {
		if (props.selected && ed.current && !ref.current?.closest("[inert]")) {
			// Home keeps the models mounted while hiding the editor surface.
			// Measure it before a console link positions the cursor.
			ed.current.layout();
			ed.current.focus();
			live.current.focus(ed.current);
		}
	}, [props.selected]);

	useEffect(() => {
		if (primary) {
			const transparentCanvas = hasBackdrop;
			applyMonacoTheme(
				theme,
				p.accent,
				p.italicComments,
				p.syntax,
				transparentCanvas,
				p.contrast,
			);
		}
	}, [
		primary,
		theme,
		p.accent,
		p.italicComments,
		p.syntax,
		p.contrast,
		hasBackdrop,
	]);

	useEffect(() => {
		model(doc).updateOptions({ tabSize: p.indent, insertSpaces: true });
		const fast = p.perfMode;
		const animate = p.motion && p.animPreset !== "off" && !p.reduce && !fast;
		ed.current!.updateOptions({
			fontFamily:
				p.font === "monospace"
					? "monospace"
					: `"${p.font}", "Liberation Mono", "JetBrains Mono", monospace`,
			fontSize: p.size,
			lineHeight: p.lineHeight,
			fontLigatures: p.ligatures,
			minimap: {
				enabled: p.map && !fast && !narrow,
				renderCharacters: false,
				maxColumn: 96,
				scale: 1,
			},
			lineNumbers: p.lineNumberMode as "on" | "relative" | "off",
			wordWrap: p.wrap ? "on" : "off",
			// A second scroll animation on top of the webview's own feels late.
			smoothScrolling: false,
			cursorStyle: p.cursorStyle as
				| "line"
				| "block"
				| "underline"
				| "line-thin",
			cursorBlinking: p.reduce
				? "solid"
				: (p.cursorBlink as "blink" | "smooth" | "phase" | "expand" | "solid"),
			cursorSmoothCaretAnimation: animate && p.smoothCaret ? "on" : "off",
			bracketPairColorization: { enabled: p.bracketColors },
			renderWhitespace: p.whitespace as
				| "none"
				| "selection"
				| "boundary"
				| "all",
			guides: { indentation: p.indentGuides },
			stickyScroll: { enabled: p.stickyScroll && !fast },
			autoClosingBrackets: p.autoClose ? "languageDefined" : "never",
			autoClosingQuotes: p.autoClose ? "languageDefined" : "never",
		});
		m.editor.remeasureFonts();
	}, [
		p.indent,
		p.font,
		p.size,
		p.lineHeight,
		p.ligatures,
		p.italicComments,
		p.map,
		narrow,
		p.animPreset,
		p.lineNumberMode,
		p.wrap,
		p.motion,
		p.reduce,
		p.perfMode,
		p.cursorStyle,
		p.cursorBlink,
		p.smoothCaret,
		p.bracketColors,
		p.whitespace,
		p.indentGuides,
		p.stickyScroll,
		p.autoClose,
		doc.id,
	]);

	return <div className="pane" ref={ref} />;
});

export function moveModel(id: string, next: string) {
	const md = models.get(id);
	if (!md) return;
	models.delete(id);
	models.set(next, md);
	const lang = next.toLowerCase().endsWith(".txt") ? "plaintext" : "luau";
	if (lang !== md.getLanguageId()) m.editor.setModelLanguage(md, lang);
}
