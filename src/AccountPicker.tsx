import { Check, ChevronDown, Play, Plus, Square, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Popup } from "./Overlay";
import { joinPlace } from "./accounts";
import * as io from "./io";

type Props = {
	open: boolean;
	setOpen: (on: boolean) => void;
	launcher: string;
	clients: io.RelapseClient[];
	selected: string[];
	pinned: string[];
	select: (names: string[]) => void;
	manage: () => void;
	notify: (msg: string, kind: string) => void;
	editor: boolean;
};

export function AccountPicker({
	open,
	setOpen,
	launcher,
	clients,
	selected,
	pinned,
	select,
	manage,
	notify,
	editor,
}: Props) {
	const [profiles, setProfiles] = useState<io.ProfileRecord[]>([]);
	const [owned, setOwned] = useState<string[]>([]);
	const [target, setTarget] = useState("");
	const [draft, setDraft] = useState<string | null>(null);
	const [working, setWorking] = useState("");
	const [error, setError] = useState("");
	const chosen = selected.length
		? selected
		: [
				...new Set(
					clients
						.filter((c) => pinned.includes(c.socketPath))
						.map((c) => c.profile),
				),
			];
	const active = clients.filter((c) => c.state !== "disconnected");
	const running = new Set([...owned, ...active.map((c) => c.profile)]);
	const ready = active.filter(
		(c) => c.ready && (!chosen.length || chosen.includes(c.profile)),
	);
	const waiting = Array.from(running).filter(
		(name) => !chosen.length || chosen.includes(name),
	);
	const names = [
		...new Set([...profiles.map((p) => p.name), ...running, ...chosen]),
	];
	const idle = profiles.filter((p) => !running.has(p.name)).map((p) => p.name);
	const label =
		chosen.length === 1
			? chosen[0]
			: chosen.length
				? chosen.length + " selected"
				: "All accounts";
	const status = ready.length
		? ready.length + " ready"
		: waiting.length
			? "Starting"
			: "Not running";

	useEffect(() => {
		if (!open) return;
		let current = true;
		setError("");
		setDraft(null);
		io.relapseProfilesList()
			.then((rows) => {
				if (current) setProfiles(rows);
			})
			.catch((e) => {
				if (current) setError(String(e));
			});
		return () => {
			current = false;
		};
	}, [open]);

	useEffect(() => {
		if (!io.native || (!open && !owned.length && !editor)) return;
		let current = true;
		const refresh = () =>
			io
				.runningLaunchers()
				.then((list) => {
					if (current) setOwned(list);
				})
				.catch((e) => {
					if (current && open) setError(String(e));
				});
		void refresh();
		const timer =
			open || owned.length ? window.setInterval(refresh, 2500) : undefined;
		return () => {
			current = false;
			clearInterval(timer);
		};
	}, [open, owned.length, editor]);

	async function perform(action: string, fn: () => Promise<void>) {
		if (working) return;
		setWorking(action);
		setError("");
		try {
			await fn();
		} catch (e) {
			const message = String(e).replace(/^Error: /, "");
			setError(message);
			notify(message, "Error");
		} finally {
			setWorking("");
		}
	}

	function launch(names: string[]) {
		return perform("launch", async () => {
			const place = joinPlace(target);
			for (const name of names) {
				await io.relapseLaunch(name, place, undefined, launcher);
				setOwned((old) => [...new Set([...old, name])]);
				notify("Started " + name, "Success");
			}
		});
	}

	function stop(names: string[]) {
		return perform("stop", async () => {
			if (
				!(await io.confirmAction(
					"Stop launchers started by this beta for " +
						names.join(", ") +
						"? Unsaved game progress may be lost.",
				))
			)
				return;
			const n = await io.stopLaunchers(names);
			notify(
				"Requested shutdown of " + n + " launcher" + (n === 1 ? "" : "s"),
				"Info",
			);
			setOwned(await io.runningLaunchers());
		});
	}

	return (
		<>
			{editor && (
				<button
					type="button"
					className="accountTrigger"
					aria-haspopup="dialog"
					aria-expanded={open}
					title={label + " · " + status + " · Select accounts"}
					onClick={() => setOpen(true)}
				>
					<i
						className={
							"runLight " +
							(ready.length ? "ready" : waiting.length ? "waiting" : "")
						}
					/>
					<b>{label}</b>
					<small>{status}</small>
					<ChevronDown />
				</button>
			)}
			{open && (
				<Popup label="Accounts" close={() => setOpen(false)}>
					<div className="accountSheet sheet">
						<div className="accountHead row">
							<b>Accounts</b>
							<small className="grow">
								{running.size ? running.size + " running" : "None running"}
							</small>
							<button
								type="button"
								title="Manage profiles"
								onClick={() => {
									setOpen(false);
									manage();
								}}
							>
								<Users />
							</button>
							<button
								type="button"
								title={draft === null ? "Add profile" : "Cancel adding profile"}
								onClick={() => setDraft(draft === null ? "" : null)}
							>
								{draft === null ? <Plus /> : <X />}
							</button>
						</div>
						{draft !== null && (
							<form
								className="row"
								onSubmit={(e) => {
									e.preventDefault();
									const name = draft.trim();
									if (!name) return;
									void perform("create", async () => {
										const profile = await io.relapseProfileCreate(name);
										setProfiles((current) => [...current, profile]);
										setDraft(null);
										select([profile.name]);
										notify("Created " + profile.name, "Success");
									});
								}}
							>
								<input
									className="grow"
									aria-label="New profile name"
									value={draft}
									maxLength={64}
									placeholder="Profile name"
									onChange={(e) => setDraft(e.target.value)}
								/>
								<button type="submit" disabled={!!working || !draft.trim()}>
									Create
								</button>
							</form>
						)}
						<div className="accountList">
							{names.map((name) => {
								const user =
									active.find((c) => c.profile === name)?.username ||
									profiles.find((p) => p.name === name)?.account?.username;
								const checked = chosen.includes(name);
								const live = running.has(name);
								const canStop = owned.includes(name);
								return (
									<div key={name} className="accountEntry row">
										<button
											type="button"
											className="accountChoice grow"
											aria-pressed={checked}
											title={checked ? "Deselect " + name : "Select " + name}
											onClick={() =>
												select(
													checked
														? chosen.filter((n) => n !== name)
														: [...chosen, name],
												)
											}
										>
											<Check />
											<i
												className={
													"runLight " +
													(active.some((c) => c.profile === name && c.ready)
														? "ready"
														: live
															? "waiting"
															: "")
												}
											/>
											<b>{name}</b>
											<small>{user}</small>
										</button>
										<button
											type="button"
											className="accountLaunch"
											disabled={!!working || (live && !canStop)}
											title={
												live && !canStop
													? "Started outside this beta"
													: undefined
											}
											onClick={() => (canStop ? stop([name]) : launch([name]))}
										>
											{canStop ? "Stop" : live ? "Running" : "Launch"}
										</button>
									</div>
								);
							})}
							{!names.length && (
								<small>
									{io.native
										? "No profiles yet. Use + to add one."
										: "Use the desktop app to manage accounts."}
								</small>
							)}
						</div>
						{error && (
							<div className="accountError" role="alert">
								{error}
							</div>
						)}
						<div className="joinBlock">
							<label>
								Join
								<input
									value={target}
									onChange={(e) => setTarget(e.target.value)}
									placeholder="Place ID or game link"
								/>
							</label>
							<div className="row">
								<button
									type="button"
									disabled={!!working || !idle.length}
									onClick={() => launch(idle)}
								>
									<Play />
									{working === "launch" ? "Launching…" : "Launch all"}
								</button>
								<button
									type="button"
									className="selectionMode"
									title="Clear selection to include all ready accounts"
									aria-label="Include all ready accounts"
									disabled={!chosen.length}
									onClick={() => select([])}
								>
									{chosen.length ? chosen.length + " selected" : "All ready"}
								</button>
								<button
									type="button"
									disabled={!!working || !owned.length}
									title="Stop launchers started by this beta"
									onClick={() => stop(owned)}
								>
									<Square />
									Stop all
								</button>
							</div>
						</div>
					</div>
				</Popup>
			)}
		</>
	);
}
