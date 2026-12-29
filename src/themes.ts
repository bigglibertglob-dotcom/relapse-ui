export type HolidayKind =
	"none" | "winter" | "halloween" | "sakura" | "autumn" | "newyear";

export type ThemeDef = {
	id: string;
	name: string;
	category: "light" | "dark" | "holiday" | "live" | "custom";
	scene?: Scene;
	selection?: string;
	types?: string;
	properties?: string;
	constants?: string;
	/** Optional palette tone for exported themes. */
	tone?: "black" | "cool" | "warm" | "vivid";
	light?: boolean;
	holiday?: HolidayKind;
	accent: string;
	bg: string;
	bar: string;
	panel: string;
	edge: string;
	hover: string;
	muted: string;
	fg: string;
	bright?: string;
	/** [keyword, callable, string, builtin, number, comment, identifier] without leading # */
	tokens: [string, string, string, string, string, string, string];
};

export const scenes = [
	"Bloom",
	"Aurora",
	"Mainframe",
	"Nebula",
	"Inferno",
	"Arctic",
	"Synthwave",
	"Deep Tide",
	"Firefly",
	"Monsoon",
	"Lattice",
	"Sakura",
	"Still Water",
] as const;
export type Scene = (typeof scenes)[number];

// Scene palettes share contrast ratios and use the accent for highlights.
function live(
	scene: Scene,
	bg: string,
	bar: string,
	accent: string,
	keyword: string,
	strings: string,
	builtin: string,
): ThemeDef {
	const mix = (amount: number, target = accent) =>
		"#" +
		[1, 3, 5]
			.map((i) => {
				const base = parseInt(bg.slice(i, i + 2), 16);
				return Math.round(
					base + (parseInt(target.slice(i, i + 2), 16) - base) * amount,
				)
					.toString(16)
					.padStart(2, "0");
			})
			.join("");
	const fg = mix(0.84, "#f6f7ff");
	return {
		id: "Live" + scene.replaceAll(" ", ""),
		name: scene,
		category: "live",
		scene,
		bg,
		bar,
		accent,
		fg,
		panel: mix(0.055),
		hover: mix(0.11),
		edge: mix(0.17),
		muted: mix(0.62, "#e4ebfc"),
		bright: "#f8faff",
		tokens: [
			keyword,
			accent.slice(1),
			strings,
			builtin,
			keyword,
			mix(0.53, "#cdd7ed").slice(1),
			fg.slice(1),
		],
	};
}

const sceneThemes = [
	live("Bloom", "#190f18", "#130c13", "#f6a6c3", "ec84a9", "fcd1ad", "bba8ff"),
	live("Aurora", "#0d1627", "#0a1120", "#81cdff", "ab9ffd", "e9c688", "70e4ce"),
	live(
		"Mainframe",
		"#06100c",
		"#050c09",
		"#64e9a0",
		"4ceb8e",
		"d3ea82",
		"90f7d8",
	),
	live("Nebula", "#100e20", "#0d0a19", "#b3a1ff", "e19ce3", "f4cf98", "8dbffa"),
	live(
		"Inferno",
		"#190f0e",
		"#130b0a",
		"#ffa462",
		"ff845d",
		"ffda89",
		"ffb39e",
	),
	live("Arctic", "#121c28", "#0e1720", "#a5dbff", "98bcf8", "f9ddad", "8bdcd9"),
	live(
		"Synthwave",
		"#180d2a",
		"#11091f",
		"#fa7dcc",
		"e784ff",
		"ffc27a",
		"72e7f8",
	),
	live(
		"Deep Tide",
		"#0a1824",
		"#07121b",
		"#58cddd",
		"7ebcfa",
		"e4c590",
		"8be5d8",
	),
	live(
		"Firefly",
		"#0e1512",
		"#09100d",
		"#bfde79",
		"95d68b",
		"f3d188",
		"8edccb",
	),
	live(
		"Monsoon",
		"#131821",
		"#0e121a",
		"#9abadf",
		"a1a4e5",
		"e9be98",
		"92cdcb",
	),
	live(
		"Lattice",
		"#0b1020",
		"#080b17",
		"#7cbcff",
		"a798eb",
		"f5c986",
		"86dddb",
	),
	live("Sakura", "#1b101b", "#140c14", "#ffadcf", "eb90b1", "f0c798", "b59af4"),
	live(
		"Still Water",
		"#09191a",
		"#071213",
		"#7bddd2",
		"91cfce",
		"edd196",
		"7fb8e6",
	),
];

export const themes: ThemeDef[] = [
	// ── Light themes ──────────────────────────────────────────────────────────
	{
		id: "Falcon",
		name: "Alabaster",
		category: "light",
		light: true,
		accent: "#d93b60",
		bg: "#ffffff",
		bar: "#f6f7f9",
		panel: "#ffffff",
		edge: "#e5e7ee",
		hover: "#edf0f5",
		muted: "#606b7d",
		fg: "#252b37",
		bright: "#0f1420",
		tokens: [
			"be245f",
			"1a5ec4",
			"93540c",
			"0d7468",
			"6d3ec2",
			"66738a",
			"232936",
		],
	},
	{
		id: "Light",
		name: "Porcelain",
		category: "light",
		light: true,
		accent: "#426acb",
		bg: "#fbfcfd",
		bar: "#f4f6f9",
		panel: "#ffffff",
		edge: "#dce1e9",
		hover: "#e9edf5",
		muted: "#637086",
		fg: "#333d51",
		bright: "#0a1020",
		tokens: [
			"9147b8",
			"175bb8",
			"9b470e",
			"167468",
			"955121",
			"647586",
			"304054",
		],
	},
	{
		id: "CatppuccinLatte",
		name: "Latte",
		category: "light",
		light: true,
		accent: "#8839ef",
		bg: "#eff1f5",
		bar: "#e6e9ef",
		panel: "#f7f8fb",
		edge: "#ccd0da",
		hover: "#dce0e8",
		muted: "#6c6f85",
		fg: "#4c4f69",
		bright: "#232634",
		tokens: [
			"8839ef",
			"1e66f5",
			"40a02b",
			"df8e1d",
			"fe640b",
			"8c8fa1",
			"4c4f69",
		],
	},
	{
		id: "SolarizedLight",
		name: "Solarized",
		category: "light",
		light: true,
		accent: "#268bd2",
		bg: "#fdf6e3",
		bar: "#eee8d5",
		panel: "#fcf5e1",
		edge: "#d9d1bc",
		hover: "#e5dec8",
		muted: "#657b83",
		fg: "#3b4e54",
		bright: "#073642",
		tokens: [
			"859900",
			"268bd2",
			"2aa198",
			"b58900",
			"d33682",
			"93a1a1",
			"3b4e54",
		],
	},

	// ── Dark themes ───────────────────────────────────────────────────────────
	{
		id: "Dark",
		name: "Graphite",
		category: "dark",
		tone: "black",
		accent: "#96bdff",
		bg: "#101113",
		bar: "#151618",
		panel: "#1a1b1e",
		edge: "#2a2c30",
		hover: "#222428",
		muted: "#9a9fa9",
		fg: "#d9dce2",
		bright: "#f6f7fb",
		tokens: [
			"c3a4fc",
			"87bcf9",
			"eac296",
			"7bd4bf",
			"e7a5ac",
			"858e94",
			"dce0e8",
		],
	},
	{
		id: "Obsidian",
		name: "Midnight",
		category: "dark",
		tone: "cool",
		accent: "#60a5fa",
		bg: "#0a0c10",
		bar: "#0f1218",
		panel: "#141821",
		edge: "#222836",
		hover: "#1a202c",
		muted: "#8792a8",
		fg: "#d8e0ef",
		bright: "#f8fafc",
		tokens: [
			"f472b6",
			"60a5fa",
			"a5f3fc",
			"34d399",
			"fbbf24",
			"64748b",
			"e2e8f0",
		],
	},
	{
		id: "Tide",
		name: "Tide",
		category: "dark",
		tone: "cool",
		accent: "#64d9c7",
		bg: "#0b151b",
		bar: "#0e1a21",
		panel: "#13232b",
		edge: "#223640",
		hover: "#19303a",
		muted: "#90a8b4",
		fg: "#d4e6ed",
		bright: "#eef8fc",
		tokens: [
			"a4afff",
			"6cdad3",
			"e6d290",
			"8fc9fc",
			"f0a8b8",
			"789698",
			"d7e6ed",
		],
	},
	{
		id: "Ember",
		name: "Ember",
		category: "dark",
		tone: "warm",
		accent: "#ffad83",
		bg: "#191414",
		bar: "#1e1919",
		panel: "#251e1f",
		edge: "#382e30",
		hover: "#322829",
		muted: "#b4a2a3",
		fg: "#ede1dd",
		bright: "#fff5f1",
		tokens: [
			"f299b1",
			"f8bb88",
			"eed494",
			"90cbc2",
			"cbb1fa",
			"a08b89",
			"ede1dd",
		],
	},
	{
		id: "CatppuccinMocha",
		name: "Mocha",
		category: "dark",
		tone: "vivid",
		accent: "#cba6f7",
		bg: "#1e1e2e",
		bar: "#181825",
		panel: "#242437",
		edge: "#313244",
		hover: "#2a2b3d",
		muted: "#a6adc8",
		fg: "#cdd6f4",
		bright: "#f5f7ff",
		tokens: [
			"cba6f7",
			"89b4fa",
			"a6e3a1",
			"94e2d5",
			"fab387",
			"7f849c",
			"cdd6f4",
		],
	},
	{
		id: "TokyoNight",
		name: "Tokyo Night",
		category: "dark",
		tone: "cool",
		accent: "#7aa2f7",
		bg: "#1a1b26",
		bar: "#16161e",
		panel: "#1f2335",
		edge: "#292e42",
		hover: "#24283b",
		muted: "#828bb8",
		fg: "#c0caf5",
		bright: "#eef2ff",
		tokens: [
			"bb9af7",
			"7aa2f7",
			"9ece6a",
			"7dcfff",
			"ff9e64",
			"626b91",
			"c0caf5",
		],
	},
	{
		id: "Nord",
		name: "Nord",
		category: "dark",
		tone: "cool",
		accent: "#88c0d0",
		bg: "#242933",
		bar: "#1f242d",
		panel: "#2e3440",
		edge: "#3b4252",
		hover: "#353c4a",
		muted: "#9aa5ba",
		fg: "#d8dee9",
		bright: "#eceff4",
		tokens: [
			"b48ead",
			"88c0d0",
			"a3be8c",
			"81a1c1",
			"ebcb8b",
			"7b88a1",
			"e5e9f0",
		],
	},
	{
		id: "RosePine",
		name: "Rosé Pine",
		category: "dark",
		tone: "vivid",
		accent: "#ebbcba",
		bg: "#191724",
		bar: "#14121d",
		panel: "#1f1d2e",
		edge: "#2e2b40",
		hover: "#26233a",
		muted: "#908caa",
		fg: "#e0def4",
		bright: "#f8f7ff",
		tokens: [
			"c4a7e7",
			"9ccfd8",
			"f6c177",
			"31748f",
			"eb6f92",
			"7c7896",
			"e0def4",
		],
	},
	{
		id: "Dracula",
		name: "Dracula",
		category: "dark",
		tone: "vivid",
		accent: "#bd93f9",
		bg: "#1e1f29",
		bar: "#191a21",
		panel: "#282a36",
		edge: "#3a3d4e",
		hover: "#323546",
		muted: "#98a2c4",
		fg: "#f8f8f2",
		bright: "#ffffff",
		tokens: [
			"ff79c6",
			"50fa7b",
			"f1fa8c",
			"8be9fd",
			"bd93f9",
			"7684b0",
			"f8f8f2",
		],
	},
	{
		id: "Gruvbox",
		name: "Gruvbox",
		category: "dark",
		tone: "warm",
		accent: "#fe8019",
		bg: "#1d2021",
		bar: "#17191a",
		panel: "#282828",
		edge: "#3c3836",
		hover: "#32302f",
		muted: "#a89984",
		fg: "#ebdbb2",
		bright: "#fbf1c7",
		tokens: [
			"fb4934",
			"fabd2f",
			"b8bb26",
			"8ec07c",
			"d3869b",
			"928374",
			"ebdbb2",
		],
	},
	{
		id: "Relapse",
		name: "Relapse",
		category: "dark",
		tone: "black",
		accent: "#ff6383",
		bg: "#161616",
		bar: "#121212",
		panel: "#1d1d1e",
		edge: "#29292a",
		hover: "#272729",
		muted: "#929295",
		fg: "#c3c3c5",
		bright: "#f3f3f4",
		tokens: [
			"fefefe",
			"c9d3e6",
			"a3c9a8",
			"9fb8d9",
			"d9b28c",
			"7b818c",
			"dcdfe4",
		],
	},
	{
		id: "Onyx",
		name: "Onyx",
		category: "dark",
		tone: "black",
		accent: "#7c9cff",
		bg: "#000000",
		bar: "#060607",
		panel: "#0d0d10",
		edge: "#1f1f25",
		hover: "#17171b",
		muted: "#8f919d",
		fg: "#d8dae2",
		bright: "#ffffff",
		tokens: [
			"c792ea",
			"82aaff",
			"c3e88d",
			"ffcb6b",
			"f78c6c",
			"6c7184",
			"d8dae2",
		],
	},
	{
		id: "Carbon",
		name: "Carbon",
		category: "dark",
		tone: "black",
		accent: "#78a9ff",
		bg: "#161616",
		bar: "#0f0f0f",
		panel: "#212121",
		edge: "#353535",
		hover: "#2a2a2a",
		muted: "#a2a9b0",
		fg: "#dde1e6",
		bright: "#ffffff",
		tokens: [
			"be95ff",
			"78a9ff",
			"42be65",
			"3ddbd9",
			"ff7eb6",
			"7f868e",
			"dde1e6",
		],
	},
	{
		id: "Abyss",
		name: "Abyss",
		category: "dark",
		tone: "cool",
		accent: "#3fa9f5",
		bg: "#050d18",
		bar: "#07111f",
		panel: "#0c1929",
		edge: "#183150",
		hover: "#10233a",
		muted: "#8398b3",
		fg: "#c7d6ea",
		bright: "#f2f8ff",
		tokens: [
			"5ab0ff",
			"9ddcff",
			"7fe0b0",
			"66d9d0",
			"f2b36b",
			"607b9c",
			"c7d6ea",
		],
	},
	{
		id: "GitHubDark",
		name: "GitHub Dark",
		category: "dark",
		tone: "cool",
		accent: "#58a6ff",
		bg: "#0d1117",
		bar: "#010409",
		panel: "#161b22",
		edge: "#30363d",
		hover: "#1c2129",
		muted: "#8b949e",
		fg: "#c9d1d9",
		bright: "#f0f6fc",
		tokens: [
			"ff7b72",
			"d2a8ff",
			"a5d6ff",
			"79c0ff",
			"ffa657",
			"8b949e",
			"c9d1d9",
		],
	},
	{
		id: "OneDark",
		name: "One Dark",
		category: "dark",
		tone: "cool",
		accent: "#61afef",
		bg: "#282c34",
		bar: "#21252b",
		panel: "#2f343e",
		edge: "#3e4451",
		hover: "#363c47",
		muted: "#a0a7b4",
		fg: "#c8ced9",
		bright: "#ffffff",
		tokens: [
			"c678dd",
			"61afef",
			"98c379",
			"e5c07b",
			"d19a66",
			"858c9a",
			"c8ced9",
		],
	},
	{
		id: "SolarizedDark",
		name: "Solarized Dark",
		category: "dark",
		tone: "cool",
		accent: "#2aa198",
		bg: "#002b36",
		bar: "#00252f",
		panel: "#073642",
		edge: "#15505f",
		hover: "#0b3f4c",
		muted: "#93a1a1",
		fg: "#b9c6c6",
		bright: "#fdf6e3",
		tokens: [
			"9fb300",
			"4aa8e8",
			"2fb5ab",
			"c99a14",
			"e8814f",
			"7a9299",
			"b9c6c6",
		],
	},
	{
		id: "Everforest",
		name: "Everforest",
		category: "dark",
		tone: "warm",
		accent: "#a7c080",
		bg: "#272e33",
		bar: "#1e2326",
		panel: "#2e383c",
		edge: "#414b50",
		hover: "#374145",
		muted: "#9da9a0",
		fg: "#d3c6aa",
		bright: "#f2ead3",
		tokens: [
			"e67e80",
			"a7c080",
			"dbbc7f",
			"83c092",
			"d699b6",
			"859289",
			"d3c6aa",
		],
	},
	{
		id: "Kanagawa",
		name: "Kanagawa",
		category: "dark",
		tone: "warm",
		accent: "#e6c384",
		bg: "#1f1f28",
		bar: "#16161d",
		panel: "#2a2a37",
		edge: "#3a3a4c",
		hover: "#2f2f3d",
		muted: "#a09f95",
		fg: "#dcd7ba",
		bright: "#f5f0d5",
		tokens: [
			"a892cc",
			"7e9cd8",
			"98bb6c",
			"7fb4ca",
			"d27e99",
			"85847c",
			"dcd7ba",
		],
	},
	{
		id: "Vesper",
		name: "Vesper",
		category: "dark",
		tone: "warm",
		accent: "#ffc799",
		bg: "#101010",
		bar: "#0b0b0b",
		panel: "#1a1a1a",
		edge: "#2b2b2b",
		hover: "#222222",
		muted: "#a0a0a0",
		fg: "#e6e6e6",
		bright: "#ffffff",
		tokens: [
			"b8b8b8",
			"ffc799",
			"99ffe4",
			"ffd9b8",
			"ffb38a",
			"7c7c7c",
			"e6e6e6",
		],
	},
	{
		id: "Crimson",
		name: "Crimson",
		category: "dark",
		tone: "warm",
		accent: "#f0485f",
		bg: "#140c0e",
		bar: "#0f090a",
		panel: "#1e1215",
		edge: "#3b2026",
		hover: "#2b181c",
		muted: "#ad9197",
		fg: "#ecdcde",
		bright: "#ffffff",
		tokens: [
			"ff6b7d",
			"ffb3a7",
			"f0b27a",
			"e58fa8",
			"d9a0e8",
			"8f6f76",
			"ecdcde",
		],
	},
	{
		id: "Synthwave",
		name: "Synthwave Classic",
		category: "dark",
		tone: "vivid",
		accent: "#ff7edb",
		bg: "#1e1833",
		bar: "#181229",
		panel: "#28203f",
		edge: "#41346a",
		hover: "#322850",
		muted: "#aa9dca",
		fg: "#ece6fb",
		bright: "#ffffff",
		tokens: [
			"fede5d",
			"36f9f6",
			"ff9a76",
			"72f1b8",
			"f97e72",
			"8a7eb2",
			"ece6fb",
		],
	},
	{
		id: "Monokai",
		name: "Monokai",
		category: "dark",
		tone: "vivid",
		accent: "#a6e22e",
		bg: "#272822",
		bar: "#1e1f1a",
		panel: "#2f302a",
		edge: "#45463d",
		hover: "#3a3b33",
		muted: "#a9aa98",
		fg: "#f8f8f2",
		bright: "#ffffff",
		tokens: [
			"ff6a9b",
			"a6e22e",
			"e6db74",
			"66d9ef",
			"ae81ff",
			"95917f",
			"f8f8f2",
		],
	},
	{
		id: "Jade",
		name: "Jade",
		category: "dark",
		tone: "vivid",
		accent: "#3ddc97",
		bg: "#0a1310",
		bar: "#080f0d",
		panel: "#101d18",
		edge: "#1f352d",
		hover: "#162720",
		muted: "#87a398",
		fg: "#d3e5dc",
		bright: "#f4fff9",
		tokens: [
			"3ddc97",
			"9be8ff",
			"f2d388",
			"7fd1c4",
			"ffab7a",
			"6b8a7b",
			"d3e5dc",
		],
	},
	{
		id: "Amethyst",
		name: "Amethyst",
		category: "dark",
		tone: "vivid",
		accent: "#a874ff",
		bg: "#130e1c",
		bar: "#0f0b17",
		panel: "#1c1529",
		edge: "#32264a",
		hover: "#261c39",
		muted: "#a093b8",
		fg: "#e4dcf2",
		bright: "#ffffff",
		tokens: [
			"b78aff",
			"8fc7ff",
			"9be3b0",
			"f0a6d8",
			"ffb37a",
			"7d6f98",
			"e4dcf2",
		],
	},

	// ── Holiday themes ────────────────────────────────────────────────────────
	{
		id: "WinterFrost",
		name: "Winter Frost",
		category: "holiday",
		light: true,
		holiday: "winter",
		accent: "#2563eb",
		bg: "#f5faff",
		bar: "#ebf3fb",
		panel: "#ffffff",
		edge: "#cfe0f3",
		hover: "#dfecf9",
		muted: "#57708f",
		fg: "#1e324a",
		bright: "#0b1a2e",
		tokens: [
			"b91c4a",
			"1d4ed8",
			"0f766e",
			"0284c7",
			"7c3aed",
			"7b93b0",
			"1e324a",
		],
	},
	{
		id: "CozyHearth",
		name: "Holiday Pine",
		category: "holiday",
		holiday: "winter",
		accent: "#f43f5e",
		bg: "#0e1714",
		bar: "#0b1210",
		panel: "#14221d",
		edge: "#243a32",
		hover: "#1c2f28",
		muted: "#8ea89e",
		fg: "#dfece6",
		bright: "#f6fffb",
		tokens: [
			"fb7185",
			"7dd3fc",
			"fde047",
			"6ee7b7",
			"fca5a5",
			"6f8c82",
			"dfece6",
		],
	},
	{
		id: "SpookyDusk",
		name: "Halloween",
		category: "holiday",
		holiday: "halloween",
		accent: "#ff7a29",
		bg: "#130f1c",
		bar: "#0f0b17",
		panel: "#1b1528",
		edge: "#322747",
		hover: "#261e38",
		muted: "#a596bd",
		fg: "#ece4f7",
		bright: "#fbf7ff",
		tokens: [
			"ff8c42",
			"c084fc",
			"a3e635",
			"f472b6",
			"facc15",
			"7e6f99",
			"ece4f7",
		],
	},
	{
		id: "SakuraBloom",
		name: "Sakura Spring",
		category: "holiday",
		light: true,
		holiday: "sakura",
		accent: "#df4d83",
		bg: "#fff8fa",
		bar: "#faeef2",
		panel: "#ffffff",
		edge: "#edd6de",
		hover: "#f5e3ea",
		muted: "#8a6875",
		fg: "#3d2530",
		bright: "#201018",
		tokens: [
			"c72c6c",
			"7e47c4",
			"2c7a62",
			"b85a1c",
			"d9468f",
			"9f7e8b",
			"3d2530",
		],
	},
	{
		id: "AutumnMaple",
		name: "Autumn Maple",
		category: "holiday",
		holiday: "autumn",
		accent: "#e8873c",
		bg: "#191310",
		bar: "#140f0c",
		panel: "#231a15",
		edge: "#3b2c23",
		hover: "#2e221b",
		muted: "#b59b8b",
		fg: "#f0e3d8",
		bright: "#fff7f0",
		tokens: [
			"f28b50",
			"eab66b",
			"a3c977",
			"e56b6f",
			"d8a4f2",
			"937c6d",
			"f0e3d8",
		],
	},
	{
		id: "MidnightGold",
		name: "New Year Gold",
		category: "holiday",
		holiday: "newyear",
		accent: "#efc352",
		bg: "#0b0c11",
		bar: "#10121a",
		panel: "#161924",
		edge: "#282c3d",
		hover: "#1f2332",
		muted: "#9499b0",
		fg: "#e6e7f0",
		bright: "#ffffff",
		tokens: [
			"f3c969",
			"89b4fa",
			"a7e8bd",
			"f5a3b7",
			"d6b4fc",
			"787e99",
			"e6e7f0",
		],
	},
	{
		id: "Studio",
		name: "Relapse Dark",
		category: "dark",
		tone: "black",
		accent: "#91d2f5",
		bg: "#1b1b1d",
		bar: "#161618",
		panel: "#202023",
		edge: "#323236",
		hover: "#2b2b2f",
		muted: "#a1a1aa",
		fg: "#dedee3",
		bright: "#fafaff",
		tokens: [
			"c79ad7",
			"e7d999",
			"e3a989",
			"78cce5",
			"a8d5ac",
			"87958c",
			"bcdbf5",
		],
	},
	...sceneThemes,
];

export const accents = [
	"#d93b60",
	"#96bdff",
	"#60a5fa",
	"#b69bff",
	"#64d9c7",
	"#8ad6a0",
	"#ebc474",
	"#ff8c52",
];

export type WallpaperPreset = {
	id: string;
	name: string;
	preview: string;
	background: string;
	holiday?: HolidayKind;
};

export const wallpapers: WallpaperPreset[] = [
	{
		id: "softmesh",
		name: "Pastel Silk",
		preview:
			"radial-gradient(at 15% 20%, #f9c5d5 0, transparent 55%), radial-gradient(at 85% 25%, #c5d9ff 0, transparent 55%), radial-gradient(at 50% 85%, #d9c8ff 0, transparent 60%), #eef2f9",
		background:
			"radial-gradient(ellipse at 12% 16%, rgba(236, 72, 153, 0.28), transparent 52%), radial-gradient(ellipse at 86% 20%, rgba(59, 130, 246, 0.26), transparent 52%), radial-gradient(ellipse at 48% 90%, rgba(168, 85, 247, 0.24), transparent 58%), linear-gradient(135deg, #f3f5fc 0%, #e9eef8 100%)",
	},
	{
		id: "aurora",
		name: "Aurora Waves",
		preview:
			"radial-gradient(at 20% 25%, #2dd4bf 0, transparent 55%), radial-gradient(at 80% 35%, #6366f1 0, transparent 55%), radial-gradient(at 50% 85%, #ec4899 0, transparent 55%), #0c1220",
		background:
			"radial-gradient(ellipse at 18% 20%, rgba(45, 212, 191, 0.42), transparent 54%), radial-gradient(ellipse at 82% 28%, rgba(99, 102, 241, 0.45), transparent 54%), radial-gradient(ellipse at 52% 88%, rgba(236, 72, 153, 0.34), transparent 58%), linear-gradient(145deg, #090e1a 0%, #10172a 100%)",
	},
	{
		id: "sunset",
		name: "Sunset Glow",
		preview:
			"radial-gradient(at 20% 20%, #fb7185 0, transparent 58%), radial-gradient(at 80% 75%, #fbbf24 0, transparent 58%), #261428",
		background:
			"radial-gradient(ellipse at 20% 18%, rgba(251, 113, 133, 0.48), transparent 55%), radial-gradient(ellipse at 82% 76%, rgba(251, 191, 36, 0.36), transparent 56%), radial-gradient(ellipse at 55% 40%, rgba(139, 92, 246, 0.35), transparent 60%), linear-gradient(160deg, #1b1024 0%, #2a1728 100%)",
	},
	{
		id: "cybergrid",
		name: "Studio Grid",
		preview:
			"radial-gradient(circle at 75% 20%, #60a5fa55, transparent 55%), repeating-linear-gradient(0deg, #ffffff12 0 1px, transparent 1px 16px), repeating-linear-gradient(90deg, #ffffff12 0 1px, transparent 1px 16px), #0f131d",
		background:
			"radial-gradient(ellipse at 78% 18%, rgba(96, 165, 250, 0.32), transparent 54%), radial-gradient(ellipse at 22% 84%, rgba(244, 114, 182, 0.25), transparent 54%), repeating-linear-gradient(0deg, rgba(148, 163, 184, 0.08) 0 1px, transparent 1px 28px), repeating-linear-gradient(90deg, rgba(148, 163, 184, 0.08) 0 1px, transparent 1px 28px), #0d111a",
	},
	{
		id: "winter",
		name: "Winter Sky",
		holiday: "winter",
		preview:
			"radial-gradient(at 30% 15%, #93c5fd 0, transparent 60%), radial-gradient(at 80% 80%, #bae6fd 0, transparent 55%), #0f2544",
		background:
			"radial-gradient(ellipse at 25% 15%, rgba(147, 197, 253, 0.45), transparent 55%), radial-gradient(ellipse at 80% 75%, rgba(186, 230, 253, 0.35), transparent 55%), linear-gradient(165deg, #0c1f3a 0%, #163256 50%, #1d3f6b 100%)",
	},
	{
		id: "sakura",
		name: "Sakura Mist",
		holiday: "sakura",
		preview:
			"radial-gradient(at 25% 25%, #fbcfe8 0, transparent 60%), radial-gradient(at 80% 75%, #fde68a 0, transparent 55%), #fdf2f8",
		background:
			"radial-gradient(ellipse at 22% 22%, rgba(244, 114, 182, 0.32), transparent 55%), radial-gradient(ellipse at 78% 72%, rgba(251, 191, 36, 0.2), transparent 52%), radial-gradient(ellipse at 60% 25%, rgba(251, 207, 232, 0.55), transparent 58%), linear-gradient(145deg, #fff5f8 0%, #fce7f3 100%)",
	},
	{
		id: "spooky",
		name: "Moonlit Dusk",
		holiday: "halloween",
		preview:
			"radial-gradient(at 72% 24%, #fb923c 0, transparent 48%), radial-gradient(at 25% 75%, #9333ea 0, transparent 55%), #120b1e",
		background:
			"radial-gradient(ellipse at 75% 22%, rgba(251, 146, 60, 0.38), transparent 46%), radial-gradient(ellipse at 22% 76%, rgba(147, 51, 234, 0.42), transparent 54%), linear-gradient(160deg, #0d0816 0%, #1a102b 100%)",
	},
	{
		id: "newyear",
		name: "Starlight Gold",
		holiday: "newyear",
		preview:
			"radial-gradient(at 30% 20%, #facc15 0, transparent 50%), radial-gradient(at 75% 80%, #818cf8 0, transparent 55%), #090b14",
		background:
			"radial-gradient(ellipse at 28% 18%, rgba(250, 204, 21, 0.32), transparent 52%), radial-gradient(ellipse at 76% 80%, rgba(129, 140, 248, 0.32), transparent 55%), linear-gradient(160deg, #070912 0%, #121526 100%)",
	},
];

export const themeCategories = {
	dark: "Dark",
	light: "Light",
	holiday: "Holidays",
	live: "Live themes",
} as const;

export type ThemeCategory = keyof typeof themeCategories;

// Keep custom ownership separate from how a palette is displayed.
export function themeCategory(t: ThemeDef): ThemeCategory {
	if (t.category !== "custom") return t.category;
	if (t.scene) return "live";
	if (t.holiday && t.holiday !== "none") return "holiday";
	return t.light ? "light" : "dark";
}

export function themeSections(palettes: ThemeDef[]) {
	return (Object.keys(themeCategories) as ThemeCategory[]).map((id) => ({
		id,
		title: themeCategories[id],
		themes: palettes.filter((t) => themeCategory(t) === id),
	}));
}

export function allThemes(custom: ThemeDef[] = []): ThemeDef[] {
	return [...themes, ...custom];
}

export function themeFor(id: string, custom: ThemeDef[] = []): ThemeDef {
	return (
		custom.find((t) => t.id === id) ??
		themes.find((t) => t.id === id) ??
		themes[0]
	);
}

export function seasonalThemeId(now = new Date()): string {
	const m = now.getMonth() + 1;
	const d = now.getDate();
	if ((m === 12 && d >= 30) || (m === 1 && d <= 3)) return "MidnightGold";
	if (m === 12 || (m === 1 && d <= 15)) return "WinterFrost";
	if ((m === 3 && d >= 20) || m === 4 || (m === 5 && d <= 15))
		return "SakuraBloom";
	if (m === 10 || (m === 11 && d <= 2)) return "SpookyDusk";
	if (m === 11) return "AutumnMaple";
	return "Falcon";
}

export function hexWithAlpha(hex: string, percent: number): string {
	const clean = hex.replace("#", "").trim();
	const full =
		clean.length === 3
			? clean
					.split("")
					.map((c) => c + c)
					.join("")
			: clean.slice(0, 6);
	if (!/^[0-9a-fA-F]{6}$/.test(full)) return hex;
	const a = Math.round((Math.max(0, Math.min(100, percent)) * 255) / 100)
		.toString(16)
		.padStart(2, "0");
	return "#" + full + a;
}

/** Preserve the chosen swatch; adjust only the foreground ink on low-contrast themes. */
export function accentInk(theme: ThemeDef, accent: string) {
	const rgb = (hex: string) =>
		[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
	function luminance(channels: number[]) {
		const [r, g, b] = channels.map((value) => {
			const s = value / 255;
			return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
		});
		return r * 0.2126 + g * 0.7152 + b * 0.0722;
	}
	const backgrounds = [theme.bg, theme.bar, theme.panel].map((hex) =>
		luminance(rgb(hex)),
	);
	const color = rgb(accent);
	const end = backgrounds[0] > 0.179 ? 0 : 255;
	for (let step = 0; step <= 20; step++) {
		const ink = color.map((c) => Math.round(c + ((end - c) * step) / 20));
		const l = luminance(ink);
		if (
			backgrounds.every(
				(bg) => (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05) >= 4.5,
			)
		)
			return step === 0
				? accent
				: "#" + ink.map((c) => c.toString(16).padStart(2, "0")).join("");
	}
	return theme.fg;
}

export function parseThemeExtension(raw: string): ThemeDef {
	const obj = JSON.parse(raw);
	if (
		!obj ||
		typeof obj !== "object" ||
		Array.isArray(obj) ||
		!(obj.colors || obj.bg || obj.tokens || obj.accent)
	)
		throw Error("Expected a Relapse or VS Code theme with colors.");
	const c = (obj.colors || {}) as Record<string, string>;
	const pickHex = (val: unknown, fallback: string) => {
		if (typeof val !== "string") return fallback;
		const color = val.trim();
		if (/^#[a-f\d]{3,4}$/i.test(color))
			return "#" + [...color.slice(1, 4)].map((ch) => ch + ch).join("");
		return /^#[a-f\d]{6}([a-f\d]{2})?$/i.test(color)
			? color.slice(0, 7)
			: fallback;
	};
	const strip = (val: unknown, fallback: string) =>
		typeof val === "string" && /^#?[0-9a-fA-F]{6}$/.test(val.trim())
			? val.trim().replace("#", "")
			: fallback;
	const light =
		typeof obj.light === "boolean"
			? obj.light
			: obj.type === "light" || obj.category === "light";
	const base = light ? themes[0] : themes[4];
	const name =
		typeof obj.name === "string" && obj.name.trim()
			? obj.name.trim().slice(0, 32)
			: "Custom Theme";
	const requestedId =
		typeof obj.id === "string" && obj.id.trim()
			? obj.id.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "Custom_" + Date.now()
			: "Custom_" +
				name.replace(/[^a-zA-Z0-9]/g, "") +
				"_" +
				(Date.now() % 999);
	const id = themes.some((t) => t.id === requestedId)
		? `Custom_${requestedId}`
		: requestedId;
	const rawTokens = Array.isArray(obj.tokens) ? obj.tokens : [];
	const tokens: ThemeDef["tokens"] = [
		strip(rawTokens[0], base.tokens[0]),
		strip(rawTokens[1], base.tokens[1]),
		strip(rawTokens[2], base.tokens[2]),
		strip(rawTokens[3], base.tokens[3]),
		strip(rawTokens[4], base.tokens[4]),
		strip(rawTokens[5], base.tokens[5]),
		strip(rawTokens[6], base.tokens[6]),
	];
	return {
		id,
		name,
		category: "custom",
		scene: scenes.includes(obj.scene) ? obj.scene : undefined,
		selection:
			pickHex(obj.selection || c["editor.selectionBackground"], "") ||
			undefined,
		types: pickHex(obj.types, "") || undefined,
		properties: pickHex(obj.properties, "") || undefined,
		constants: pickHex(obj.constants, "") || undefined,
		light,
		holiday: [
			"none",
			"winter",
			"halloween",
			"autumn",
			"sakura",
			"newyear",
		].includes(obj.holiday)
			? (obj.holiday as HolidayKind)
			: undefined,
		accent: pickHex(
			obj.accent || c.focusBorder || c["button.background"],
			base.accent,
		),
		bg: pickHex(obj.bg || c["editor.background"], base.bg),
		bar: pickHex(
			obj.bar || c["sideBar.background"] || c["titleBar.activeBackground"],
			base.bar,
		),
		panel: pickHex(
			obj.panel || c["panel.background"] || c["editorWidget.background"],
			base.panel,
		),
		edge: pickHex(
			obj.edge || c["panel.border"] || c["sideBar.border"],
			base.edge,
		),
		hover: pickHex(obj.hover || c["list.hoverBackground"], base.hover),
		muted: pickHex(obj.muted || c.descriptionForeground, base.muted),
		fg: pickHex(obj.fg || c["editor.foreground"] || c.foreground, base.fg),
		bright: pickHex(obj.bright, base.bright || (light ? "#0f1420" : "#ffffff")),
		tokens,
	};
}

export type SurfaceConfig = {
	surfaceOpacity: number;
	opacity: number;
	blur: number;
	bgBlur: number;
	bgOpacity: number;
	bgDim: number;
	radius: number;
	animPreset: string;
	motion: boolean;
	reduce: boolean;
	perfMode: boolean;
	hasBackdrop: boolean;
	live: boolean;
};

const animCurves: Record<string, [string, string, string]> = {
	snappy: ["70ms", "130ms", "cubic-bezier(0.2, 0, 0, 1)"],
	smooth: ["120ms", "210ms", "cubic-bezier(0.22, 1, 0.36, 1)"],
	bouncy: ["150ms", "280ms", "cubic-bezier(0.34, 1.45, 0.64, 1)"],
	minimal: ["60ms", "90ms", "ease-out"],
	off: ["0ms", "0ms", "linear"],
};

export function surface(
	theme: ThemeDef,
	accent: string,
	cfg?: Partial<SurfaceConfig>,
): Record<string, string> {
	const light = !!theme.light;
	const hasBackdrop = !!cfg?.hasBackdrop;
	const perf = !!cfg?.perfMode;
	const windowAlpha = hasBackdrop ? (cfg?.surfaceOpacity ?? 88) : 100;
	// Leave room for animation between two coats of the theme color. Their
	// combined opacity must match the slider, even just below 100%.
	const sAlpha = cfg?.live ? windowAlpha * 0.68 : windowAlpha;
	const liveBase = cfg?.live
		? hexWithAlpha(theme.bg, ((windowAlpha - sAlpha) * 100) / (100 - sAlpha))
		: "transparent";
	const barAlpha = sAlpha < 100 ? Math.max(10, sAlpha - 4) : 100;
	const blurPx = perf ? 0 : (cfg?.blur ?? 14);
	const radius = cfg?.radius ?? 8;
	const preset =
		!cfg || cfg.motion === false || cfg.reduce || perf
			? "off"
			: cfg.animPreset || "smooth";
	const [durFast, durMed, ease] = animCurves[preset] ?? animCurves.smooth;

	return {
		"--bg": theme.bg,
		"--bar": theme.bar,
		"--panel": theme.panel,
		"--edge": theme.edge,
		"--hover": theme.hover,
		"--muted": theme.muted,
		"--fg": theme.fg,
		"--bright": theme.bright ?? (light ? "#0f1420" : "#f6f7fb"),
		"--accent": accent,
		"--ink": accentInk(theme, accent),
		"--tint": `color-mix(in srgb, ${accent} ${light ? 11 : 15}%, transparent)`,
		"--surface-alpha": sAlpha + "%",
		"--live-base": liveBase,
		"--bar-alpha": barAlpha + "%",
		"--bg-surface":
			sAlpha < 100
				? `color-mix(in srgb, ${theme.bg} ${sAlpha}%, transparent)`
				: theme.bg,
		"--bar-surface":
			barAlpha < 100
				? `color-mix(in srgb, ${theme.bar} ${barAlpha}%, transparent)`
				: theme.bar,
		"--panel-surface":
			sAlpha < 100
				? `color-mix(in srgb, ${theme.panel} ${Math.min(100, sAlpha + 3)}%, transparent)`
				: theme.panel,
		"--alpha": (cfg?.opacity ?? 94) + "%",
		"--blur": blurPx + "px",
		"--bg-blur": (perf ? 0 : (cfg?.bgBlur ?? 0)) + "px",
		"--bg-opacity": String((cfg?.bgOpacity ?? 50) / 100),
		"--bg-dim": String((cfg?.bgDim ?? 12) / 100),
		"--radius": radius + "px",
		"--radius-sm": Math.max(0, Math.round(radius * 0.65)) + "px",
		"--radius-lg": Math.round(radius * 1.4) + "px",
		"--dur-fast": durFast,
		"--dur-med": durMed,
		"--ease": ease,
	};
}
