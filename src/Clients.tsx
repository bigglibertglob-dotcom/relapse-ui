import "./clients.css";
import { invoke } from "@tauri-apps/api/core";
import {
	ArrowLeft,
	ChevronDown,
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

type LocalSession = {
	userId?: number;
	pid?: number;
	universeId?: number;
	placeId?: number;
	playing?: boolean;
	leftGame?: boolean;
};
export type Client = LocalSession & {
	username: string;
	game?: string;
	avatar?: string;
};
type Game = { name?: string; icon?: string };
type Copier = { copy: (text: string) => void };

function useFeed<T>(
	command: "local_session" | "experience" | "player_name" | "player_avatar",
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
					command === "local_session"
						? { profile: key === "*" ? null : key }
						: command === "experience"
							? { universeId: key }
							: typeof key === "number"
								? { userId: key }
								: { username: key };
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
	if (!url || (broken !== undefined && broken === (stamp ?? 0)))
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
	const shown =
		text.length > 18 ? text.slice(0, 8) + "…" + text.slice(-4) : text;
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

type PlayerProps = Copier & {
	entry?: io.RelapseClient;
	standalone?: { data?: LocalSession; failed?: boolean };
	profile?: io.ProfileRecord;
	targeted?: boolean;
	onToggle?: () => void;
	refresh: number;
};

const PlayerRow = memo(function PlayerRow({
	standalone,
	entry,
	profile,
	targeted,
	onToggle,
	refresh,
	copy,
}: PlayerProps) {
	const profileSession = useFeed<LocalSession>(
		"local_session",
		entry?.profile || "",
		refresh,
		2000,
	);
	const session = standalone ?? profileSession;
	const record = session.failed ? undefined : session.data;
	const live = record?.playing ? record : undefined;
	const profileName = entry?.profile;
	const cachedId = entry?.userId || profile?.account?.userId;
	const userId = record?.userId || cachedId;
	const sameAccount = !record?.userId || record.userId === cachedId;
	const username = sameAccount
		? entry?.username || profile?.account?.username
		: undefined;
	const player = useFeed<string>(
		"player_name",
		username ? 0 : userId || 0,
		refresh,
		60000,
	);
	const name =
		username ||
		player.data ||
		(userId
			? "User " + userId
			: profileName ||
				(io.native && !session.data && !session.failed
					? "Checking account…"
					: "No active account"));
	const avatarFeed = useFeed<string>(
		"player_avatar",
		userId || username || "",
		refresh,
		30000,
	);
	// Keep the place, title, and universe together across account switches and teleports.
	const matchesPlace =
		(!live?.placeId || !entry?.placeId || live.placeId === entry.placeId) &&
		(!live?.universeId ||
			!entry?.universeId ||
			live.universeId === entry.universeId);
	const metadata =
		matchesPlace &&
		!record?.leftGame &&
		sameAccount &&
		entry?.state !== "disconnected"
			? entry
			: undefined;
	const gameId = live?.universeId || metadata?.universeId;
	const placeId = live?.placeId || metadata?.placeId;
	const pid = (entry?.state !== "disconnected" && entry?.pid) || record?.pid;
	const game = useFeed<Game>("experience", gameId || 0, refresh, 30000);
	const state =
		live || gameId || placeId
			? "Playing"
			: !entry
				? pid
					? "Roblox open"
					: "Local session"
				: entry.state === "connecting"
					? "Connecting…"
					: entry.state === "disconnected"
						? "Disconnected"
						: "Waiting for game";
	const profileDetail =
		profileName && profileName !== "Default" && profileName !== name
			? profileName + " · "
			: "";
	const title =
		game.data?.name ||
		metadata?.placeName ||
		(gameId
			? game.failed || game.data
				? "Game unavailable"
				: "Loading game…"
			: placeId
				? "In experience"
				: session.failed
					? "Session unavailable"
					: io.native && !record
						? "Checking session…"
						: "No game detected");
	return (
		<tr className={"clientRow" + (targeted ? " pinned" : "")}>
			<td className="playerCell">
				{entry && (
					<button
						type="button"
						className="clientTarget"
						title={targeted ? "Unpin client" : "Pin client"}
						aria-label={"Pin " + name}
						aria-pressed={targeted}
						onClick={onToggle}
					>
						{targeted && <Check />}
					</button>
				)}
				<ImageSlot
					url={
						avatarFeed.data ||
						(sameAccount
							? entry?.avatar || profile?.account?.avatarDataUrl
							: undefined)
					}
					avatar
					stamp={avatarFeed.stamp}
				/>
				<div className="clientMeta">
					<b title={name}>{name}</b>
					<small>
						{profileDetail}
						{state}
					</small>
				</div>
			</td>
			<td className="gameCell">
				<ImageSlot url={game.data?.icon} stamp={game.stamp} />
				<div className="clientMeta">
					<b title={title}>{title}</b>

					{placeId && (
						<small className="place">
							Place <Id name="place ID" value={placeId} copy={copy} />
						</small>
					)}
					{metadata?.jobId && (
						<small className="place">
							Job <Id name="job ID" value={metadata.jobId} copy={copy} />
						</small>
					)}
				</div>
			</td>
			<td data-label="Game ID">
				{gameId ? <Id name="game ID" value={gameId} copy={copy} /> : "—"}
			</td>
			<td data-label="PID">
				{pid ? <Id name="PID" value={pid} copy={copy} /> : "—"}
			</td>
			{(game.failed || avatarFeed.failed || player.failed) && (
				<td className="feedError" colSpan={4}>
					Roblox data unavailable. Retrying automatically.
				</td>
			)}
		</tr>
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

	const [expanded, expand] = useState(false);
	const [refreshing, busy] = useState(false);
	const notifyRef = useRef(notify);
	notifyRef.current = notify;
	const request = useRef(0);
	const loadProfiles = useCallback(async () => {
		if (!io.native) return;
		const ticket = ++request.current;
		try {
			const [list, cfg] = await Promise.all([
				io.relapseProfilesList(),
				io.relapseConfigGet(launcherPath),
			]);
			if (ticket !== request.current) return;
			setProfiles(list);
			setConfig(cfg);
		} catch (e) {
			if (ticket === request.current)
				notifyRef.current(String(e).replace(/^Error: /, ""), "Error");
		}
	}, [launcherPath]);

	useEffect(() => {
		loadProfiles();
		return () => {
			request.current++;
		};
	}, [loadProfiles]);

	const standalone = useFeed<LocalSession>(
		"local_session",
		clients.length ? "" : "*",
		refresh,
		2000,
	);
	const connected = clients.length
		? clients.filter((c) => c.state !== "disconnected").length
		: Number(!!standalone.data?.pid && !standalone.failed);
	const anyPinned = selectedTargets.length > 0;

	async function handleRefresh() {
		busy(true);
		reload((n) => n + 1);
		try {
			await Promise.all([io.relapseRefresh(), loadProfiles()]);
		} catch (e) {
			notify(String(e).replace(/^Error: /, ""), "Error");
		} finally {
			busy(false);
		}
	}

	async function handleLaunch(profile: string) {
		setLaunching(profile);
		try {
			const pid = await io.relapseLaunch(profile, placeId, jobId, launcherPath);
			notify(`Launched profile '${profile}' (PID ${pid})`, "Success");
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
		<div className="scroll clientPage">
			<section aria-label="Clients">
				<button type="button" className="clientBack" onClick={back}>
					<ArrowLeft />
					Back to editor
				</button>
				<div className="clientHeading">
					<h2>Clients</h2>
					<span className="clientCount">
						<Monitor />
						{connected} connected
					</span>
					{anyPinned && (
						<button type="button" onClick={onClearTargets}>
							Clear pins ({selectedTargets.length})
						</button>
					)}
					<button
						type="button"
						className="refreshClients"
						disabled={refreshing}
						aria-label="Refresh clients"
						title="Refresh clients"
						onClick={handleRefresh}
					>
						<RefreshCw />
					</button>
				</div>
				<table className="roster" aria-label="Roblox clients">
					<thead>
						<tr className="clientRow heading">
							<th scope="col">Player</th>
							<th scope="col">Experience</th>
							<th scope="col">Game ID</th>
							<th scope="col">PID</th>
						</tr>
					</thead>
					<tbody>
						{clients.length ? (
							clients.map((entry) => (
								<PlayerRow
									key={entry.socketPath}
									entry={entry}
									profile={profiles.find((p) => p.name === entry.profile)}
									targeted={selectedTargets.includes(entry.socketPath)}
									onToggle={() => onToggleTarget(entry.socketPath)}
									refresh={refresh}
									copy={copy}
								/>
							))
						) : (
							<PlayerRow
								standalone={standalone}
								refresh={refresh}
								copy={copy}
							/>
						)}
					</tbody>
				</table>
				<div className="clientInfo">
					<Radio />
					<span>
						{!io.native
							? "Open the desktop app to view live sessions."
							: "Checking local sessions every 2 seconds. Roblox images refresh every 30 seconds."}
					</span>
					{io.native && (
						<button
							type="button"
							className="profileToggle"
							aria-controls="clientProfiles"
							aria-expanded={expanded}
							onClick={() => expand(!expanded)}
						>
							Profiles &amp; launcher <ChevronDown />
						</button>
					)}
				</div>
				<div id="clientProfiles" hidden={!expanded}>
					<div className="row clientTitle profilesHead">
						<h3>Profiles</h3>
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
								<button type="button" onClick={() => setCreating((v) => !v)}>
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
				</div>
			</section>
		</div>
	);
});
