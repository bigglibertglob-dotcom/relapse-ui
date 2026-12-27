import {
	Check,
	ChevronDown,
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
	allThemes,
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

/** A miniature workspace rendered with the same palette as the real editor. */
function ThemePreview({ t }: { t: ThemeDef }) {
	const [key, call, str, builtin, number, comment] = t.tokens.map(
		(c) => `#${c}`,
	);
	return (
		<svg
			className="themePreview"
			aria-hidden="true"
			viewBox="0 0 160 74"
			preserveAspectRatio="none"
		>
			<rect width="160" height="74" fill={t.bg} />
			<path fill={t.bar} d="M0 0h160v14H38v60H0Z" />
			<path stroke={t.edge} d="M0 14H160M38 14V74" />
			<g fill={t.muted}>
				<circle cx="8" cy="7" r="1.8" fill={t.accent} />
				<circle cx="14" cy="7" r="1.8" opacity=".6" />
				<circle cx="20" cy="7" r="1.8" opacity=".35" />
			</g>
			<rect
				x="4"
				y="29"
				width="30"
				height="9"
				rx="2"
				fill={t.accent}
				opacity=".16"
			/>
			<g fill="none" strokeWidth="3.3" strokeLinecap="round">
				<path
					stroke={t.muted}
					opacity=".36"
					d="M8 23h16M13 44h15M13 54h11M8 64h20"
				/>
				<path stroke={t.accent} d="M13 33.5h16" />
				<path stroke={comment} opacity=".8" d="M51 24h40" />
				<path stroke={key} d="M51 34h15M51 44h23M62 54h14M51 64h13" />
				<path stroke={builtin} d="M73 34h18M105 44h13" />
				<path stroke={call} d="M81 44h17M83 54h13" />
				<path stroke={str} d="M99 34h28M103 54h13" />
				<path stroke={number} d="M123 54h7" />
			</g>
		</svg>
	);
}

export function ThemePicker({
	p,
	set,
	results,
}: Props & { results?: ThemeDef[] }) {
	const [expanded, expand] = useState(false);
	const [cat, setCat] = useState("all");
	const groups = themeSections(p.customThemes, cat);
	const featured = [
		"Falcon",
		"Dark",
		["Falcon", "Dark"].includes(p.theme) ? "TokyoNight" : p.theme,
	];
	if (results)
		return (
			<div className="themeGrid">
				{results.map((t) => (
					<ThemeButton key={t.id} t={t} p={p} set={set} />
				))}
			</div>
		);

	return (
		<div className="themeSection">
			<div className="row galleryHeading">
				<h3 className="grow">Color theme</h3>
				<button
					type="button"
					aria-expanded={expanded}
					onClick={() => expand(!expanded)}
				>
					{expanded
						? "Hide gallery"
						: `Browse all ${allThemes(p.customThemes).length} themes`}
					<ChevronDown />
				</button>
			</div>
			<div className="themePreviews">
				{featured.map((id) => (
					<ThemeButton
						key={id}
						t={themeFor(id, p.customThemes)}
						p={p}
						set={set}
						preview
					/>
				))}
			</div>
			{expanded && (
				<div className="themeGallery scroll">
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
								aria-pressed={cat === id}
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
							Create or import your first theme in Custom themes.
						</small>
					)}
				</div>
			)}
		</div>
	);
}

/** One theme as a small swatch with its name; used in Settings and quick themes. */
export function ThemeButton({
	t,
	p,
	set,
	preview,
}: Props & { t: ThemeDef; preview?: boolean }) {
	const active = t.id === p.theme;
	return (
		<button
			type="button"
			className={preview ? "themeCard" : "themeChip"}
			aria-pressed={active}
			title={t.name}
			onClick={() =>
				set({
					theme: t.id,
					accent: t.accent,
				})
			}
		>
			{preview ? (
				<ThemePreview t={t} />
			) : (
				<i aria-hidden="true" style={{ background: t.bg, borderColor: t.edge }}>
					<b style={{ background: t.accent }} />
					<b style={{ background: "#" + t.tokens[1] }} />
					<b style={{ background: "#" + t.tokens[2] }} />
				</i>
			)}
			<span>{t.name}</span>
			{active && <Check className="themeCheck" />}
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
				<small>
					{p.accent.toUpperCase()} ·{" "}
					{p.accent === currentTheme.accent ? "Theme default" : "Custom accent"}
				</small>
			</div>
			<div className="swatches">
				{options.map((accent) => (
					<button
						type="button"
						key={accent}
						title={
							accent === currentTheme.accent
								? `Theme default · ${accent}`
								: accent
						}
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
					<small>Choose what shows through the window.</small>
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
							aria-pressed={p.bgMode === id}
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
							aria-pressed={p.bgPreset === wp.id}
							type="button"
							className={"wpCard " + (p.bgPreset === wp.id ? "selected" : "")}
							onClick={() =>
								enableBackdrop({ bgMode: "preset", bgPreset: wp.id })
							}
						>
							<div className="wpThumb" style={{ background: wp.preview }} />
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
								aria-label="Background image URL"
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
									Lower surface opacity to reveal more of the image.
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
					<b>Create a theme</b>
					<div className="grow" />
					<button type="button" onClick={exportCurrent}>
						<Copy />
						Copy active theme JSON
					</button>
				</div>
				<div className="row extNameRow">
					<label className="input grow">
						<input
							value={name}
							aria-label="Theme name"
							onChange={(e) => setName(e.target.value)}
							placeholder="Theme name"
						/>
					</label>
					<div className="segmented row">
						<button
							type="button"
							className={light ? "selected" : ""}
							aria-pressed={light}
							onClick={() => setLight(true)}
						>
							Light base
						</button>
						<button
							type="button"
							className={!light ? "selected" : ""}
							aria-pressed={!light}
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
					Save and apply
				</button>
			</div>

			<div className="extCard">
				<b>Import a Relapse or VS Code theme</b>
				<textarea
					aria-label="Theme JSON"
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
						Import theme
					</button>
				</div>
			</div>

			{p.customThemes.length > 0 && (
				<div className="extCard">
					<b>Installed themes ({p.customThemes.length})</b>
					<div className="customList">
						{p.customThemes.map((t) => (
							<div key={t.id} className="row customRow">
								<span className="dot" style={{ background: t.accent }} />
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
											...(p.theme === t.id
												? { theme: "Falcon", accent: themeFor("Falcon").accent }
												: {}),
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
