import {
	ArrowLeft,
	ChevronDown,
	Copy,
	Gamepad2,
	HardDrive,
	Monitor,
	Pencil,
	Plus,
	RefreshCw,
	Trash2,
	UserRound,
} from "lucide-react";
import { type ComponentProps, useCallback, useEffect, useState } from "react";
import { confirmAction, copy } from "./io";
import { Popup } from "./Overlay";
import { Profiles } from "./Profiles";
import "./clients.css";
import "./localClients.css";

type Client = {
	player: string;
	experience: string;
	gameId: string;
	placeId: string;
};
type Props = ComponentProps<typeof Profiles> & { back: () => void };
const storageKey = "editor.testClients.v1";

// IDs stay strings so copying a long ID never loses digits to rounding.
function readClients(): Client[] {
	const rows: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
	if (
		!Array.isArray(rows) ||
		!rows.every(
			(row) =>
				typeof row?.player === "string" &&
				row.player.trim() &&
				typeof row.experience === "string" &&
				typeof row.gameId === "string" &&
				typeof row.placeId === "string",
		)
	)
		throw Error("Couldn’t read the saved client list.");
	return rows;
}

async function changeClient(before: Client | null, after: Client | null) {
	function commit() {
		// Another editor window may have changed the list while the form was open.
		const rows = readClients();
		const index = rows.findIndex((row) => row.player === before?.player);
		if (before && JSON.stringify(rows[index]) !== JSON.stringify(before))
			throw Error(
				"This client changed in another window. Reopen it to try again.",
			);
		if (!after) {
			if (index < 0) return rows;
			rows.splice(index, 1);
		} else {
			const name = after.player.toLowerCase();
			if (
				rows.some((row, i) => i !== index && row.player.toLowerCase() === name)
			)
				throw Error("A client with that player name already exists.");
			rows[index < 0 ? rows.length : index] = after;
		}
		localStorage.setItem(storageKey, JSON.stringify(rows));
		return rows;
	}
	return navigator.locks
		? navigator.locks.request(storageKey, commit)
		: commit();
}

function ClientForm({
	client,
	close,
	save,
}: {
	client: Client | null;
	close: () => void;
	save: (next: Client) => Promise<void>;
}) {
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const title = client ? "Edit client" : "Add client";
	return (
		<Popup label={title} close={close}>
			<form
				className="clientForm"
				autoComplete="off"
				onSubmit={async (event) => {
					event.preventDefault();
					if (busy) return;
					const data = new FormData(event.currentTarget);
					const field = (key: keyof Client) =>
						String(data.get(key) ?? "").trim();
					const player = field("player");
					if (!player) return setError("Enter a player name.");
					const gameId = field("gameId");
					const placeId = field("placeId");
					if (!/^\d*$/.test(gameId) || !/^\d*$/.test(placeId))
						return setError("Game and place IDs can only contain digits.");
					setBusy(true);
					try {
						await save({
							player,
							experience: field("experience"),
							gameId,
							placeId,
						});
						close();
					} catch (e) {
						setError(
							e instanceof Error ? e.message : "Couldn’t save this client.",
						);
						setBusy(false);
					}
				}}
			>
				<h3>{title}</h3>
				<label>
					Player name
					<input
						name="player"
						required
						maxLength={48}
						defaultValue={client?.player}
					/>
				</label>
				<label>
					Experience
					<input
						name="experience"
						placeholder="Optional"
						maxLength={100}
						defaultValue={client?.experience}
					/>
				</label>
				<label>
					Game ID
					<input
						name="gameId"
						inputMode="numeric"
						placeholder="Optional"
						maxLength={20}
						defaultValue={client?.gameId}
					/>
				</label>
				<label>
					Place ID
					<input
						name="placeId"
						inputMode="numeric"
						placeholder="Optional"
						maxLength={20}
						defaultValue={client?.placeId}
					/>
				</label>
				{error && (
					<div className="error" role="alert">
						{error}
					</div>
				)}
				<div className="row modalFoot">
					<button type="button" onClick={close}>
						Cancel
					</button>
					<button type="submit" className="primary" disabled={busy}>
						{client ? "Save changes" : "Add client"}
					</button>
				</div>
			</form>
		</Popup>
	);
}

export function LocalClients({ back, p, set, notify }: Props) {
	const [clients, setClients] = useState<Client[]>([]);
	const [error, setError] = useState("");
	const [editing, edit] = useState<Client | "new" | null>(null);
	const [expanded, expand] = useState(false);
	const reload = useCallback(() => {
		try {
			setClients(readClients());
			setError("");
		} catch {
			setError("Couldn’t read the saved client list. Try refreshing.");
		}
	}, []);
	useEffect(() => {
		function sync(event: StorageEvent) {
			if (event.key === storageKey || event.key === null) reload();
		}
		window.addEventListener("storage", sync);
		reload();
		return () => window.removeEventListener("storage", sync);
	}, [reload]);

	async function remove(client: Client) {
		try {
			if (
				await confirmAction(
					`Remove “${client.player}” from your local clients?`,
				)
			)
				setClients(await changeClient(client, null));
		} catch (e) {
			notify(String(e), "Error");
		}
	}

	function idButton(id: string, label: string) {
		if (!id) return "—";
		return (
			<button
				type="button"
				className="copyId"
				title={`Copy ${label} (${id})`}
				aria-label={`Copy ${label} ${id}`}
				onClick={() =>
					copy(id).then(
						() => notify(`${label} copied`, "Success"),
						() => notify(`Couldn’t copy ${label}.`, "Error"),
					)
				}
			>
				<code>{id}</code>
				<Copy />
			</button>
		);
	}

	return (
		<div className="scroll clientPage localClients">
			<section aria-label="Clients">
				<button type="button" className="clientBack" onClick={back}>
					<ArrowLeft /> Back to editor
				</button>
				<div className="clientHeading">
					<h2>Clients</h2>
					<span className="clientCount" aria-live="polite">
						<Monitor />
						{clients.length} saved
					</span>
					<button
						type="button"
						className="primary"
						onClick={() => edit("new")}
						disabled={!!error}
					>
						<Plus /> Add client
					</button>
					<button
						type="button"
						className="refreshClients"
						aria-label="Refresh clients"
						title="Refresh clients"
						onClick={reload}
					>
						<RefreshCw />
					</button>
				</div>
				{error && (
					<p className="error" role="alert">
						{error}
					</p>
				)}
				<table className="roster" aria-label="Local test clients">
					<thead>
						<tr className="clientRow heading">
							<th scope="col">Player</th>
							<th scope="col">Experience</th>
							<th scope="col">Game ID</th>
							<th scope="col">Actions</th>
						</tr>
					</thead>
					<tbody>
						{!clients.length && !error && (
							<tr className="clientRow">
								<td colSpan={4} className="row localEmpty">
									<div className="portrait fallback">
										<UserRound />
									</div>
									<div className="clientMeta">
										<b>No clients yet</b>
										<small>
											Add a test player to keep their experience and IDs here.
										</small>
									</div>
								</td>
							</tr>
						)}
						{clients.map((client) => (
							<tr className="clientRow" key={client.player}>
								<td className="playerCell">
									<div className="portrait fallback">
										<UserRound />
									</div>
									<div className="clientMeta">
										<b title={client.player}>{client.player}</b>
									</div>
								</td>
								<td className="gameCell">
									<div className="gameIcon fallback">
										<Gamepad2 />
									</div>
									<div className="clientMeta">
										<b title={client.experience}>{client.experience || "—"}</b>
										{client.placeId && (
											<small className="place">
												Place {idButton(client.placeId, "Place ID")}
											</small>
										)}
									</div>
								</td>
								<td data-label="Game ID">
									{idButton(client.gameId, "Game ID")}
								</td>
								<td className="row clientActions">
									<button
										type="button"
										title={`Edit ${client.player}`}
										onClick={() => edit(client)}
									>
										<Pencil />
									</button>
									<button
										type="button"
										title={`Remove ${client.player}`}
										onClick={() => remove(client)}
									>
										<Trash2 />
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
				<div className="clientInfo">
					<HardDrive /> Clients you add manually are saved on this device.
					<button
						type="button"
						className="profileToggle"
						aria-controls="clientProfiles"
						aria-expanded={expanded}
						onClick={() => expand(!expanded)}
					>
						Editor profiles <ChevronDown />
					</button>
				</div>
				<div id="clientProfiles" hidden={!expanded}>
					<div className="row profilesHead">
						<h3>Editor profiles</h3>
					</div>
					{expanded && <Profiles p={p} set={set} notify={notify} />}
				</div>
			</section>
			{editing && (
				<ClientForm
					client={editing === "new" ? null : editing}
					close={() => edit(null)}
					save={async (client) => {
						setClients(
							await changeClient(editing === "new" ? null : editing, client),
						);
					}}
				/>
			)}
		</div>
	);
}
