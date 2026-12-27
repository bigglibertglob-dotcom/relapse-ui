import { invoke } from "@tauri-apps/api/core";
import {
	ArrowLeft,
	Check,
	Copy,
	FolderOpen,
	Gamepad2,
	Monitor,
	Pencil,
	Play,
	Plus,
	Radio,
	RefreshCw,
	Star,
	Trash2,
	UserRound,
	X,
} from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import * as io from "./io";

export type Client = {
	username: string;
	game?: string;
	pid?: number;
	avatar?: string;
	universeId?: number;
	placeId?: number;
	playing?: boolean;
};

type Game = { name?: string; icon?: string };
type Copier = { copy: (text: string) => void };

function useFeed<T>(
	command: string,
	key: string | number,
	refresh: number,
	interval: number,
) {
	const [state, write] = useState<{
		key: string | number;
		data?: T;
		failed?: boolean;
		stamp?: number;
	}>({ key });

	useEffect(() => {
		if (!io.native || !key) return;
		let disposed = false,
			timer = 0,
			misses = 0;
		async function poll() {
			try {
				const args =
					command === "experience" ? { universeId: key } : { username: key };
				const data = await invoke<T>(command, args);
				if (disposed) return;
				misses = 0;
				write({ key, data, stamp: Date.now() });
			} catch {
				if (disposed) return;
				misses++;
				write((old) => ({
					...(old.key === key ? old : { key }),
					failed: true,
				}));
			}
			timer = window.setTimeout(poll, Math.min(interval * 2 ** misses, 120000));
		}
		poll();
		return () => {
			disposed = true;
			clearTimeout(timer);
		};
	}, [command, key, refresh, interval]);
	return state.key === key ? state : { key };
}

function ImageSlot({
	url,
	avatar = false,
	stamp,
}: {
	url?: string;
	avatar?: boolean;
	stamp?: number;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const label = avatar ? "Roblox avatar" : "Experience icon";
	const [broken, fail] = useState<number>();
	const Icon = avatar ? UserRound : Gamepad2;
	const css = avatar ? "portrait" : "gameIcon";
	if (!url || (broken !== undefined && broken === stamp))
		return (
			<div className={css + " fallback"}>
				<Icon />
			</div>
		);
	return (
		<>
			<button
				type="button"
				className="artButton"
				title={"Enlarge " + label}
				onClick={() => dialog.current?.showModal()}
			>
				<img
					className={css}
					src={url}
					alt={label}
					referrerPolicy="no-referrer"
					onError={() => fail(stamp ?? 0)}
				/>
			</button>
			<dialog
				className="artDialog"
				ref={dialog}
				aria-label={label}
				onPointerDown={(e) => {
					if (e.target === e.currentTarget) dialog.current?.close();
				}}
			>
				<img src={url} alt={label} referrerPolicy="no-referrer" />
				<button
					type="button"
					title="Close preview"
					onClick={() => dialog.current?.close()}
				>
					<X />
				</button>
			</dialog>
		</>
	);
}

function Id({
	name,
	value,
	copy,
}: Copier & { name: string; value: string | number }) {
	const text = String(value);
	const shown = text.length > 18 ? text.slice(0, 8) + "…" + text.slice(-4) : text;
	return (
		<button
			type="button"
			className="copyId"
			title={"Copy " + name + " (" + text + ")"}
			onClick={() => copy(text)}
		>
			<code>{shown}</code>
			<Copy />
		</button>
	);
}

const RelapseClientRow = memo(function RelapseClientRow({
	entry,
	targeted,
	anyPinned,
	onToggle,
	refresh,
	copy,
}: {
	entry: io.RelapseClient;
	targeted: boolean;
	anyPinned: boolean;
	onToggle: () => void;
	refresh: number;
} & Copier) {
	const avatarFeed = useFeed<string>(
		"player_avatar",
		!entry.avatar && entry.username ? entry.username : "",
		refresh,
		30000,
	);
	const game = useFeed<Game>(
		"experience",
		entry.universeId || 0,
		refresh,
		30000,
	);
	const activeForExec = anyPinned ? targeted : entry.ready;
	const stateText = entry.ready
		? entry.outputReady
			? "Ready · Console linked"
			: "Ready"
		: entry.state === "waiting"
			? "Waiting for game"
			: entry.state === "connecting"
				? "Connecting…"
				: "Disconnected";

	return (
		<div className={"clientRow " + (activeForExec ? "targetedRow" : "")}>
			<div className="row">
				<button
					type="button"
					className={"clientTarget " + (targeted ? "selected" : "")}
					title={
						targeted
							? "Pinned for Execute (click to unpin)"
							: "Pin this client for Execute"
					}
					aria-pressed={targeted}
					onClick={onToggle}
				>
					{targeted && <Check />}
				</button>
				<ImageSlot
					url={entry.avatar || avatarFeed.data}
					avatar
					stamp={avatarFeed.stamp}
				/>
				<div className="clientMeta">
					<div className="row clientNameRow">
						<b>{entry.profile}</b>
						<span
							className={
								"badge " +
								(entry.ready
									? "badgeReady"
									: entry.state === "waiting"
										? "badgeWait"
										: "badgeOff")
							}
						>
							{entry.ready ? "Ready" : entry.state === "waiting" ? "Waiting" : entry.state}
						</span>
					</div>
					<small>
						{entry.username ? `@${entry.username} · ` : ""}
						{stateText}
					</small>
				</div>
			</div>
			<div className="row">
				<ImageSlot url={game.data?.icon} stamp={game.stamp} />
				<div className="clientMeta">
					<b>
						{game.data?.name ||
							entry.placeName ||
							(entry.placeId ? "In experience" : "No game joined")}
					</b>
					{entry.placeId && (
						<small className="place">
							Place <Id name="place ID" value={entry.placeId} copy={copy} />
						</small>
					)}
					{entry.jobId && (
						<small className="place">
							Job <Id name="job ID" value={entry.jobId} copy={copy} />
						</small>
					)}
				</div>
			</div>
			<div>
				{entry.universeId ? (
					<Id name="game ID" value={entry.universeId} copy={copy} />
				) : (
					"—"
				)}
			</div>
			<div>
				{entry.pid ? <Id name="PID" value={entry.pid} copy={copy} /> : "—"}
			</div>
		</div>
	);
});

export const Clients = memo(function Clients({
	clients,
	selectedTargets,
	onToggleTarget,
	onClearTargets,
	launcherPath,
	onOpenRelapseDir,
	back,
	copy,
	notify,
}: {
	clients: io.RelapseClient[];
	selectedTargets: string[];
	onToggleTarget: (socketPath: string) => void;
	onClearTargets: () => void;
	launcherPath: string;
	onOpenRelapseDir: (kind: "workspace" | "autoexec") => void;
	back: () => void;
	notify: (msg: string, kind?: string) => void;
} & Copier) {
	const [refresh, reload] = useState(0);
	const [profiles, setProfiles] = useState<io.ProfileRecord[]>([]);
	const [config, setConfig] = useState<io.RelapseConfig | null>(null);
	const [placeId, setPlaceId] = useState("");
	const [jobId, setJobId] = useState("");
	const [creating, setCreating] = useState(false);
	const [newName, setNewName] = useState("");
	const [launching, setLaunching] = useState("");

	const loadProfiles = useCallback(async () => {
		if (!io.native) return;
		try {
			const [list, cfg] = await Promise.all([
				io.relapseProfilesList(),
				io.relapseConfigGet(launcherPath),
			]);
			setProfiles(list);
			setConfig(cfg);
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}, [launcherPath, notify]);

	useEffect(() => {
		loadProfiles();
	}, [loadProfiles, refresh]);

	const readyCount = clients.filter((c) => c.ready).length;
	const anyPinned = selectedTargets.length > 0;

	async function handleRefresh() {
		reload((n) => n + 1);
		try {
			await io.relapseRefresh();
			await loadProfiles();
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	async function handleLaunch(profile: string) {
		setLaunching(profile);
		try {
			const pid = await io.relapseLaunch(
				profile,
				placeId,
				jobId,
				launcherPath,
			);
			notify(
				`Launched profile '${profile}' (PID ${pid})`,
				"Success",
			);
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		} finally {
			setLaunching("");
		}
	}

	async function handleCreate() {
		const trimmed = newName.trim();
		if (!trimmed) return;
		try {
			await io.relapseProfileCreate(trimmed);
			setNewName("");
			setCreating(false);
			notify(`Created profile '${trimmed}'`, "Success");
			await loadProfiles();
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	async function handleSetDefault(profile: string) {
		try {
			const updated = await io.relapseConfigSet(
				{ defaultProfile: profile },
				launcherPath,
			);
			setConfig(updated);
			notify(`Default profile set to '${profile}'`, "Success");
			await loadProfiles();
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	async function handleRename(profile: string) {
		const next = window.prompt(`Rename profile '${profile}' to:`, profile);
		if (!next || next.trim() === profile) return;
		try {
			await io.relapseProfileRename(profile, next.trim());
			notify(`Renamed profile '${profile}' to '${next.trim()}'`, "Success");
			await loadProfiles();
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	async function handleDelete(profile: string) {
		if (
			!(await io.confirmAction(
				`Delete Relapse profile '${profile}' and its local data?`,
			))
		)
			return;
		try {
			await io.relapseProfileDelete(profile);
			notify(`Deleted profile '${profile}'`, "Success");
			await loadProfiles();
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		}
	}

	return (
		<div className="home scroll clients">
			<section>
				<button type="button" className="return" onClick={back}>
					<ArrowLeft />
					Back to editor
				</button>

				<div className="row clientTitle">
					<h2>Clients</h2>
					<div className="grow" />
					<Monitor />
					<span>
						{readyCount} ready · {clients.length} active
					</span>
					{anyPinned && (
						<button
							type="button"
							title="Execute on all ready clients"
							onClick={onClearTargets}
						>
							Clear pins ({selectedTargets.length})
						</button>
					)}
					<button
						type="button"
						title="Rescan Relapse sockets and profiles"
						onClick={handleRefresh}
					>
						<RefreshCw />
					</button>
				</div>

				<div className="roster">
					<div className="clientRow heading">
						<span>Profile &amp; Status</span>
						<span>Experience</span>
						<span>Game ID</span>
						<span>PID</span>
					</div>
					{clients.length > 0 ? (
						clients.map((entry) => (
							<RelapseClientRow
								key={entry.socketPath}
								entry={entry}
								targeted={selectedTargets.includes(entry.socketPath)}
								anyPinned={anyPinned}
								onToggle={() => onToggleTarget(entry.socketPath)}
								refresh={refresh}
								copy={copy}
							/>
						))
					) : (
						<div className="clientEmpty row">
							<Radio />
							<div className="grow">
								<b>No active Relapse clients detected</b>
								<small>
									Watching <code>/tmp/relapse-*.sock</code> automatically.
									Launch a profile below to connect.
								</small>
							</div>
							{io.native && config?.defaultProfile && (
								<button
									type="button"
									className="primary"
									disabled={!!launching}
									onClick={() => handleLaunch(config.defaultProfile)}
								>
									<Play fill="currentColor" />
									Launch {config.defaultProfile}
								</button>
							)}
						</div>
					)}
				</div>

				<div className="row clientTitle profilesHead">
					<h3>Profiles &amp; Launcher</h3>
					<div className="grow" />
					{io.native && (
						<>
							<button
								type="button"
								title="Open Relapse workspace folder in Explorer"
								onClick={() => onOpenRelapseDir("workspace")}
							>
								<FolderOpen />
								Workspace
							</button>
							<button
								type="button"
								title="Open Relapse autoexec folder in Explorer"
								onClick={() => onOpenRelapseDir("autoexec")}
							>
								<FolderOpen />
								Autoexec
							</button>
							<button
								type="button"
								onClick={() => setCreating((v) => !v)}
							>
								<Plus />
								New Profile
							</button>
						</>
					)}
				</div>

				{creating && (
					<div className="row joinTargetBar">
						<input
							className="relapseInput grow"
							placeholder="Profile name (letters, digits, ., _, -)"
							value={newName}
							onChange={(e) => setNewName(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") handleCreate();
								if (e.key === "Escape") setCreating(false);
							}}
						/>
						<button type="button" className="primary" onClick={handleCreate}>
							Create
						</button>
						<button type="button" onClick={() => setCreating(false)}>
							Cancel
						</button>
					</div>
				)}

				<div className="row joinTargetBar">
					<input
						className="relapseInput"
						placeholder="Optional Place ID to join"
						value={placeId}
						onChange={(e) => setPlaceId(e.target.value)}
					/>
					<input
						className="relapseInput grow"
						placeholder="Optional Job ID (server UUID)"
						value={jobId}
						onChange={(e) => setJobId(e.target.value)}
					/>
					{(placeId || jobId) && (
						<button
							type="button"
							title="Clear join target"
							onClick={() => {
								setPlaceId("");
								setJobId("");
							}}
						>
							<X />
						</button>
					)}
				</div>

				<div className="roster">
					{profiles.map((prof) => {
						const live = clients.find(
							(c) => c.profile === prof.name && c.state !== "disconnected",
						);
						return (
							<div className="profileRow row" key={prof.name}>
								<ImageSlot url={prof.account?.avatarDataUrl} avatar />
								<div className="grow clientMeta">
									<div className="row clientNameRow">
										<b>{prof.name}</b>
										{prof.isDefault && (
											<span className="badge badgeDefault">Default</span>
										)}
										{live && (
											<span
												className={
													"badge " + (live.ready ? "badgeReady" : "badgeWait")
												}
											>
												{live.ready ? "Running · Ready" : "Running"}
											</span>
										)}
									</div>
									<small>
										{prof.account
											? `${prof.account.displayName} (@${prof.account.username})`
											: prof.dataDir}
									</small>
								</div>
								<div className="row profileActions">
									<button
										type="button"
										className="primary"
										disabled={launching === prof.name}
										onClick={() => handleLaunch(prof.name)}
									>
										<Play fill="currentColor" />
										{launching === prof.name ? "Launching…" : "Launch"}
									</button>
									{!prof.isDefault && (
										<button
											type="button"
											title="Set as default profile"
											onClick={() => handleSetDefault(prof.name)}
										>
											<Star />
										</button>
									)}
									<button
										type="button"
										title="Rename profile"
										disabled={!!live}
										onClick={() => handleRename(prof.name)}
									>
										<Pencil />
									</button>
									{prof.name !== "Default" && (
										<button
											type="button"
											title="Delete profile"
											disabled={!!live}
											onClick={() => handleDelete(prof.name)}
										>
											<Trash2 />
										</button>
									)}
								</div>
							</div>
						);
					})}
					{!profiles.length && (
						<div className="clientEmpty row">
							<small>
								{io.native
									? "No Relapse profiles found yet."
									: "Open the desktop app to manage and launch Relapse profiles."}
							</small>
						</div>
					)}
				</div>

				<p className="row">
					<Radio />
					{!io.native
						? "Open the desktop app for live Relapse socket connections."
						: config && !config.launcherExists
							? `Launcher not found at ${config.launcherPath}. Set the path in Settings → Relapse.`
							: anyPinned
								? `Execute targets ${selectedTargets.length} pinned client(s). Unpin to target all ready clients.`
								: "Execute runs on all ready Relapse clients. Pin rows above to target specific profiles."}
				</p>
			</section>
		</div>
	);
});
