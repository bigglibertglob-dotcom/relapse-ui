import { BookMarked, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { confirmAction } from "./io";
import { applyProfile, editorProfile, type Prefs } from "./state";
import { workspaceStore } from "./workspaceStore";
import "./editorProfiles.css";

type Props = {
	p: Prefs;
	set: (patch: Partial<Prefs>) => void;
	notify: (text: string, kind?: string) => void;
};

function hasName(names: string[], name: string) {
	const key = name.toLowerCase();
	return names.some((label) => label.toLowerCase() === key);
}

function errorMessage(error: unknown) {
	return error instanceof Error && error.message
		? error.message
		: "Couldn’t access local editor profiles.";
}

export function Profiles({ p, set, notify }: Props) {
	const [names, setNames] = useState<string[] | null>(null);
	const [draft, setDraft] = useState("");
	const [pending, setPending] = useState("");
	const [error, setError] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const hintId = useId();
	const name = draft.trim();
	const duplicate = name && names && hasName(names, name);
	const hint = duplicate
		? "That name is taken. Choose another name or use Update to replace the profile."
		: draft && !name ? "Enter a name with more than just spaces." : "";
	const status = pending || (!names && !error ? "Loading profiles…" : "");
	const summary = names?.length
		? `Saved profiles (${names.length})`
		: "No saved profiles yet.";
	const canSave = !!names && !!name && !hint && !status;

	useEffect(() => {
		let active = true;
		workspaceStore.profiles().then(
			(list) => {
				if (active) setNames(list);
			},
			(e) => {
				if (active) setError(errorMessage(e));
			},
		);
		return () => {
			active = false;
		};
	}, []);

	async function run(activity: string, action: () => Promise<void>) {
		if (status) return;
		setPending(activity);
		setError("");
		try {
			await action();
		} catch (e) {
			setError(errorMessage(e));
		} finally {
			setPending("");
		}
	}

	function save(label: string, update = false) {
		void run(update ? "Updating profile…" : "Saving profile…", async () => {
			if (update) {
				const message = `Replace “${label}” with your current editor settings?`;
				if (!(await confirmAction(message))) return;
			}
			await workspaceStore.saveProfile(label, editorProfile(p), update);
			setNames(await workspaceStore.profiles());
			if (!update) {
				setDraft("");
				input.current?.focus();
			}
			notify(`${update ? "Updated" : "Saved"} editor profile “${label}”`, "Success");
		});
	}

	function apply(label: string) {
		void run("Applying profile…", async () => {
			const stored = await workspaceStore.get("profiles", label);
			if (!stored) throw Error("Profile no longer exists.");
			set(applyProfile(p, stored));
			notify(`Applied editor profile “${label}”`, "Success");
		});
	}

	function remove(label: string) {
		void run("Deleting profile…", async () => {
			if (!(await confirmAction(`Delete editor profile “${label}”?`))) return;
			await workspaceStore.remove("profiles", label);
			setNames((list) => list?.filter((item) => item !== label) ?? null);
			input.current?.focus();
			notify(`Deleted editor profile “${label}”`, "Success");
		});
	}

	function reload() {
		void run("Loading profiles…", async () => {
			setNames(await workspaceStore.profiles());
			input.current?.focus();
		});
	}

	return (
		<div className="editorProfiles">
			<p>Save your theme, wallpaper, editor settings, layout and shortcuts on this device.</p>
			<form
				className="row profileCreate"
				aria-label="Save editor profile"
				onSubmit={(event) => {
					event.preventDefault();
					if (canSave) save(name);
				}}
			>
				<label className="input">
					<BookMarked aria-hidden="true" />
					<input
						ref={input}
						aria-label="Profile name"
						aria-invalid={!!hint}
						aria-describedby={hint ? hintId : undefined}
						placeholder="Profile name"
						maxLength={48}
						autoComplete="off"
						readOnly={!!pending}
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
					/>
				</label>
				<button className="primary" type="submit" disabled={!canSave}>
					<Plus aria-hidden="true" /> Save current
				</button>
			</form>
			<small id={hintId} className="error" role="status">{hint}</small>
			{error && (
				<div className="row profileError">
					<small className="error" role="alert">{error}</small>
					<button type="button" onClick={reload}>
						<RefreshCw aria-hidden="true" /> Reload profiles
					</button>
				</div>
			)}
			<small role="status">{status || (!error && summary)}</small>
			{!!names?.length && (
				<ul aria-label="Saved editor profiles" aria-busy={!!pending}>
					{names.map((label) => (
						<li className="option" key={label}>
							<div>{label}</div>
							<div className="row profileActions">
								<button
									type="button"
									aria-label={`Apply ${label}`}
									aria-disabled={!!pending}
									onClick={() => apply(label)}
								>
									Apply
								</button>
								<button
									type="button"
									aria-label={`Update ${label}`}
									aria-disabled={!!pending}
									onClick={() => save(label, true)}
								>
									<RefreshCw aria-hidden="true" /> Update
								</button>
								<button
									type="button"
									className="profileDelete"
									aria-label={`Delete ${label}`}
									title={`Delete ${label}`}
									aria-disabled={!!pending}
									onClick={() => remove(label)}
								>
									<Trash2 aria-hidden="true" />
								</button>
							</div>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
