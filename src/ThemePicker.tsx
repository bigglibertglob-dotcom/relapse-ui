import {
	Check,
	Copy,
	Download,
	ImagePlus,
	Pipette,
	Plus,
	Trash2,
	Upload,
	X,
} from "lucide-react";
import { useState } from "react";
import * as io from "./io";
import type { Prefs } from "./state";
import {
	accents,
	parseThemeExtension,
	type ThemeDef,
	themeFor,
	themeSections,
	wallpapers,
} from "./themes";

type Props = {
	p: Prefs;
	set: (patch: Partial<Prefs>) => void;
	notify?: (msg: string, kind?: string) => void;
};

export function ThemePicker({ p, set }: Props) {
	const [cat, setCat] = useState("all");
	const groups = themeSections(p.customThemes, cat);

	return (
		<div className="themeSection">
			<div className="row themeTabs">
				{[
					["all", "All"],
					["dark", "Dark"],
					["light", "Light"],
					["holiday", "Holiday"],
					["custom", `Custom (${p.customThemes.length})`],
				].map(([id, label]) => (
					<button
						key={id}
						type="button"
						className={cat === id ? "selected" : ""}
						onClick={() => setCat(id)}
					>
						{label}
					</button>
				))}
			</div>
			{groups.map(({ title, themes }) => (
				<div className="themeGroup" key={title}>
					<h3>
						{title} <small>{themes.length}</small>
					</h3>
					<div className="themeGrid">
						{themes.map((t) => (
							<ThemeButton key={t.id} t={t} p={p} set={set} />
						))}
					</div>
				</div>
			))}
			{!groups.length && (
				<small className="mutedEmpty">
					No custom themes yet. Create or import one in Theme Extensions.
				</small>
			)}
		</div>
	);
}

/** One theme as a small swatch with its name; used in Settings and quick themes. */
export function ThemeButton({ t, p, set }: Props & { t: ThemeDef }) {
	const active = t.id === p.theme;
	return (
		<button
			type="button"
			className="themeChip"
			aria-pressed={active}
			title={t.name}
			onClick={() =>
				set({
					theme: t.id,
					accent: t.accent,
					...(t.category === "holiday" ? { holidayFx: true } : {}),
				})
			}
		>
			<i aria-hidden="true" style={{ background: t.bg, borderColor: t.edge }}>
				<b style={{ background: t.accent }} />
				<b style={{ background: "#" + t.tokens[1] }} />
				<b style={{ background: "#" + t.tokens[2] }} />
			</i>
			<span>{t.name}</span>
			{active && <Check />}
		</button>
	);
}

export function AccentPicker({ p, set }: Props) {
	const currentTheme = themeFor(p.theme, p.customThemes);
	const options = [...new Set([currentTheme.accent, ...accents])].slice(0, 8);
	return (
		<div className="option">
			<div>
				Accent color
				<small>Highlights, cursor, selection, and selected controls</small>
			</div>
			<div className="swatches">
				{options.map((accent) => (
					<button
						type="button"
						key={accent}
						title={accent}
						aria-label={"Accent " + accent}
						aria-pressed={p.accent === accent}
						style={{ background: accent }}
						onClick={() => set({ accent })}
					/>
				))}
				<label
					title="Custom accent"
					style={{
						background: options.includes(p.accent) ? undefined : p.accent,
					}}
				>
					<Pipette />
					<input
						id="accent"
						type="color"
						aria-label="Custom accent"
						value={p.accent}
						onChange={(e) => set({ accent: e.target.value })}
					/>
				</label>
			</div>
		</div>
	);
}

export function WallpaperPicker({ p, set, notify }: Props) {
	const [urlDraft, setUrlDraft] = useState(
		p.bgImage.startsWith("http") ? p.bgImage : "",
	);

	function enableBackdrop(patch: Partial<Prefs>) {
		const next: Partial<Prefs> = { ...patch };
		if (p.surfaceOpacity >= 99) {
			next.surfaceOpacity = 84;
		}
		set(next);
	}

	async function pickFile() {
		try {
			const dataUrl = await io.pickBackground();
			if (dataUrl) {
				enableBackdrop({ bgMode: "image", bgImage: dataUrl });
				notify?.("Background image/GIF applied", "Success");
			}
		} catch (e) {
			notify?.(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	return (
		<div className="bgPickerBlock">
			<div className="option">
				<div>
					Background mode
					<small>
						What shows through the panels: your desktop and other windows, a
						preset, an image or GIF, or a holiday scene
					</small>
				</div>
				<div className="segmented row">
					{(
						[
							["none", "Solid"],
							["desktop", "Desktop"],
							["preset", "Preset"],
							["image", "Image / GIF"],
							["holiday", "Holiday"],
						] as const
					).map(([id, label]) => (
						<button
							key={id}
							type="button"
							className={p.bgMode === id ? "selected" : ""}
							onClick={() =>
								id === "none"
									? set({ bgMode: "none", surfaceOpacity: 100 })
									: enableBackdrop({ bgMode: id })
							}
						>
							{label}
						</button>
					))}
				</div>
			</div>

			{p.bgMode === "preset" && (
				<div className="wallpaperGrid">
					{wallpapers.map((wp) => (
						<button
							key={wp.id}
							type="button"
							className={
								"wpCard " + (p.bgPreset === wp.id ? "selected" : "")
							}
							onClick={() =>
								enableBackdrop({ bgMode: "preset", bgPreset: wp.id })
							}
						>
							<div
								className="wpThumb"
								style={{ background: wp.preview }}
							/>
							<span>{wp.name}</span>
						</button>
					))}
				</div>
			)}

			{p.bgMode === "image" && (
				<div className="mediaDrop">
					<div className="row mediaRow">
						<button type="button" className="primary" onClick={pickFile}>
							<ImagePlus />
							Upload Image / GIF
						</button>
						<label className="input grow">
							<input
								value={urlDraft}
								onChange={(e) => setUrlDraft(e.target.value)}
								placeholder="Or paste an image / .gif URL (https://…)"
							/>
						</label>
						<button
							type="button"
							disabled={!urlDraft.trim()}
							onClick={() => {
								enableBackdrop({
									bgMode: "image",
									bgImage: urlDraft.trim(),
								});
								notify?.("Background URL applied", "Success");
							}}
						>
							Apply URL
						</button>
						{p.bgImage && (
							<button
								type="button"
								title="Remove background image"
								onClick={() => {
									setUrlDraft("");
									set({ bgImage: "", bgMode: "none", surfaceOpacity: 100 });
								}}
							>
								<X />
							</button>
						)}
					</div>
					{p.bgImage && (
						<div className="mediaPreview row">
							<img src={p.bgImage} alt="Selected background preview" />
							<div>
								<b>Active custom background</b>
								<small>
									Supports static PNG/JPG/WebP/SVG and animated GIFs. Adjust
									Surface transparency & Glass blur in Appearance for frosted
									glass depth.
								</small>
							</div>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

export function ThemeExtensionsPanel({ p, set, notify }: Props) {
	const current = themeFor(p.theme, p.customThemes);
	const [name, setName] = useState("My Theme");
	const [light, setLight] = useState(!!current.light);
	const [bg, setBg] = useState(current.bg);
	const [bar, setBar] = useState(current.bar);
	const [panel, setPanel] = useState(current.panel);
	const [edge, setEdge] = useState(current.edge);
	const [fg, setFg] = useState(current.fg);
	const [accent, setAccent] = useState(p.accent);
	const [kw, setKw] = useState("#" + current.tokens[0]);
	const [fn, setFn] = useState("#" + current.tokens[1]);
	const [str, setStr] = useState("#" + current.tokens[2]);
	const [cmt, setCmt] = useState("#" + current.tokens[5]);
	const [importText, setImportText] = useState("");

	function saveNewTheme() {
		const id =
			"Custom_" +
			(name.trim().replace(/[^a-zA-Z0-9]/g, "") || "Theme") +
			"_" +
			(Date.now() % 10000);
		const entry: ThemeDef = {
			id,
			name: name.trim() || "Custom Theme",
			category: "custom",
			light,
			accent,
			bg,
			bar,
			panel,
			edge,
			hover: light ? "#e8ecf4" : "#242733",
			muted: light ? "#697386" : "#8f96a8",
			fg,
			bright: light ? "#0f1420" : "#ffffff",
			tokens: [
				kw.replace("#", ""),
				fn.replace("#", ""),
				str.replace("#", ""),
				current.tokens[3],
				current.tokens[4],
				cmt.replace("#", ""),
				fg.replace("#", ""),
			],
		};
		set({
			customThemes: [...p.customThemes, entry],
			theme: entry.id,
			accent: entry.accent,
		});
		notify?.(`Theme "${entry.name}" installed and activated`, "Success");
	}

	function importJson() {
		try {
			const parsed = parseThemeExtension(importText);
			set({
				customThemes: [
					...p.customThemes.filter((t) => t.id !== parsed.id),
					parsed,
				],
				theme: parsed.id,
				accent: parsed.accent,
			});
			setImportText("");
			notify?.(`Imported theme "${parsed.name}"`, "Success");
		} catch (e) {
			notify?.(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	async function exportCurrent() {
		try {
			await io.copy(JSON.stringify(current, null, 2));
			notify?.(`Copied "${current.name}" JSON to clipboard`, "Success");
		} catch (e) {
			notify?.(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	return (
		<div className="extPanel">
			<div className="extCard">
				<div className="row extHead">
					<b>Create Custom Theme Extension</b>
					<div className="grow" />
					<button type="button" onClick={exportCurrent}>
						<Copy />
						Export Active JSON
					</button>
				</div>
				<div className="row extNameRow">
					<label className="input grow">
						<input
							value={name}
							onChange={(e) => setName(e.target.value)}
							placeholder="Theme name"
						/>
					</label>
					<div className="segmented row">
						<button
							type="button"
							className={light ? "selected" : ""}
							onClick={() => setLight(true)}
						>
							Light base
						</button>
						<button
							type="button"
							className={!light ? "selected" : ""}
							onClick={() => setLight(false)}
						>
							Dark base
						</button>
					</div>
				</div>
				<div className="colorGrid">
					{(
						[
							["Canvas", bg, setBg],
							["Sidebar", bar, setBar],
							["Panels", panel, setPanel],
							["Borders", edge, setEdge],
							["Text", fg, setFg],
							["Accent", accent, setAccent],
							["Keywords", kw, setKw],
							["Calls", fn, setFn],
							["Strings", str, setStr],
							["Comments", cmt, setCmt],
						] as [string, string, (v: string) => void][]
					).map(([label, val, onChange]) => (
						<label key={label} className="colorChip">
							<input
								type="color"
								value={val.slice(0, 7)}
								onChange={(e) => onChange(e.target.value)}
							/>
							<span>{label}</span>
						</label>
					))}
				</div>
				<button type="button" className="primary" onClick={saveNewTheme}>
					<Plus />
					Save & Activate Theme
				</button>
			</div>

			<div className="extCard">
				<b>Import Theme JSON (Relapse or VS Code format)</b>
				<textarea
					className="jsonBox"
					rows={4}
					value={importText}
					onChange={(e) => setImportText(e.target.value)}
					placeholder='{"name": "Cyber Rose", "light": false, "bg": "#0e0c14", "bar": "#14111d", "accent": "#ff4d8d"}'
				/>
				<div className="row">
					<button
						type="button"
						className="primary"
						disabled={!importText.trim()}
						onClick={importJson}
					>
						<Upload />
						Import Theme Extension
					</button>
				</div>
			</div>

			{p.customThemes.length > 0 && (
				<div className="extCard">
					<b>Installed Custom Themes ({p.customThemes.length})</b>
					<div className="customList">
						{p.customThemes.map((t) => (
							<div key={t.id} className="row customRow">
								<span
									className="dot"
									style={{ background: t.accent }}
								/>
								<span className="grow">{t.name}</span>
								<button
									type="button"
									onClick={() => set({ theme: t.id, accent: t.accent })}
								>
									<Download />
									Use
								</button>
								<button
									type="button"
									title="Remove theme"
									onClick={() => {
										const next = p.customThemes.filter((x) => x.id !== t.id);
										set({
											customThemes: next,
											...(p.theme === t.id ? { theme: "Falcon" } : {}),
										});
									}}
								>
									<Trash2 />
								</button>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
