export type Source = "scriptblox" | "rscripts";
export type Sort = "newest" | "views" | "likes";
export type Filter = "verified" | "keyless" | "universal" | "unpatched";

export type ScriptItem = {
	key: string;
	source: Source;
	/** Passed back to fetch the script text. */
	reference: string;
	title: string;
	game: string;
	icon: string;
	views: number;
	created: string;
	badges: string[];
};

export type ScriptPage = { items: ScriptItem[]; pages: number };

export const sourceNames: Record<Source, string> = {
	scriptblox: "ScriptBlox",
	rscripts: "Rscripts",
};

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw =>
	v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {};
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const count = (v: unknown) =>
	typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;

/** Only https images from the site itself are shown. */
function picture(site: string, ...options: unknown[]) {
	for (const option of options) {
		const value = text(option);
		if (!value || value.includes("thumbnail-pending")) continue;
		try {
			const url = new URL(value, site);
			if (url.protocol === "https:") return url.href;
		} catch {
			// Try the next image.
		}
	}
	return "";
}

function scriptblox(row: Raw): ScriptItem | null {
	const id = text(row._id);
	const title = text(row.title);
	if (!id || !title) return null;
	const game = record(row.game);
	const universal = row.isUniversal === true;
	const badges: string[] = [];
	if (row.verified === true) badges.push("Verified");
	if (row.isPatched === true) badges.push("Patched");
	if (row.key === true) badges.push("Key");
	if (row.scriptType === "paid") badges.push("Paid");
	return {
		key: "scriptblox:" + id,
		source: "scriptblox",
		reference: id,
		title,
		game: universal ? "Any game" : text(game.name) || "Game not listed",
		icon: picture("https://scriptblox.com", row.image, game.imageUrl),
		views: count(row.views),
		created: text(row.createdAt),
		badges,
	};
}

function rscripts(row: Raw): ScriptItem | null {
	const id = text(row._id);
	const title = text(row.title);
	if (!id || !title) return null;
	const game = record(row.game);
	const badges: string[] = [];
	if (record(row.user).verified === true) badges.push("Verified author");
	if (row.keySystem === true) badges.push("Key");
	if (row.paid === true) badges.push("Paid");
	if (row.mobileReady === true) badges.push("Mobile");
	return {
		key: "rscripts:" + id,
		source: "rscripts",
		reference: text(row.rawScript),
		title,
		game: text(game.title) || "Any game",
		icon: picture(
			"https://rscripts.net",
			row.image,
			game.imgurl,
			game.gameLogo,
		),
		views: count(row.views),
		created: text(row.createdAt),
		badges,
	};
}

export function parsePage(source: Source, json: unknown): ScriptPage {
	const top = record(json);
	const body = source === "scriptblox" ? record(top.result) : top;
	if (!Array.isArray(body.scripts))
		throw Error(sourceNames[source] + " sent an unexpected response.");
	const read = source === "scriptblox" ? scriptblox : rscripts;
	const items = body.scripts
		.map((row) => read(record(row)))
		.filter((item): item is ScriptItem => !!item);
	const pages =
		source === "scriptblox"
			? count(body.totalPages)
			: count(record(body.info).maxPages);
	return { items, pages: pages || 1 };
}

/** Lists shift while you browse, so a later page can repeat earlier scripts. */
export function mergeItems(old: ScriptItem[], next: ScriptItem[]) {
	const seen = new Set(old.map((i) => i.key));
	return [...old, ...next.filter((i) => !seen.has(i.key) && seen.add(i.key))];
}

export function scriptFilename(title: string) {
	const stem = title
		.replace(/[^a-zA-Z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48)
		.replace(/-+$/, "");
	return (stem || "script") + ".luau";
}

export function age(iso: string, now = Date.now()) {
	const days = Math.floor((now - Date.parse(iso)) / 86_400_000);
	if (!Number.isFinite(days)) return "";
	if (days < 1) return "Today";
	if (days === 1) return "Yesterday";
	if (days < 31) return days + " days ago";
	const months = Math.max(1, Math.floor(days / 30.4));
	if (months < 12) return months + (months === 1 ? " month ago" : " months ago");
	const years = Math.floor(days / 365.25) || 1;
	return years + (years === 1 ? " year ago" : " years ago");
}
