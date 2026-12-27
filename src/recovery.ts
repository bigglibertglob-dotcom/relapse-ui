import { useEffect, useRef, useState } from "react";
import { type Recovery, workspaceStore } from "./workspaceStore";

const ownerPrefix = "relapse-drafts:";

type Entry = {
	key: string;
	path: string;
	source?: string;
	read: () => string;
	timer?: number;
	dirty: boolean;
	queued?: Pick<Recovery, "text" | "updated">;
	putStarted?: boolean;
};

function journal(
	onError: (error: unknown) => void,
	dismiss: (key: string) => void,
) {
	const owner =
		ownerPrefix + crypto.getRandomValues(new Uint32Array(4)).join("-");
	let sequence = 0;
	const entries = new Map<string, Entry>();
	const pending = new Map<string, Promise<void>>();
	const retry = new Set<string>();
	const warnings = new Set<string>();

	function warn(message: string) {
		if (warnings.has(message)) return;
		warnings.add(message);
		onError(message);
	}

	// A delete must follow even an in-flight put, without blocking other tabs.
	function enqueue(
		key: string,
		commit: () => Promise<void>,
		failed: () => void,
	) {
		const prior = pending.get(key) ?? Promise.resolve();
		const done = prior
			.then(commit)
			.catch(failed)
			.finally(() => {
				if (pending.get(key) === done) pending.delete(key);
			});
		pending.set(key, done);
		return done;
	}

	function remove(key: string) {
		retry.delete(key);
		return enqueue(
			key,
			() => workspaceStore.remove("drafts", key),
			() => {
				retry.add(key);
				warn("Couldn’t remove a recovery copy. It may appear again.");
			},
		);
	}

	function retireSource(entry: Entry) {
		const key = entry.source;
		entry.source = undefined;
		if (key) return remove(key);
	}

	function checkpoint(entry: Entry) {
		if (!entry.dirty || entries.get(entry.path) !== entry) return;
		clearTimeout(entry.timer);
		entry.timer = undefined;
		function failed() {
			if (entries.get(entry.path) !== entry) return;
			if (!entry.queued) entry.dirty = true;
			warn("Couldn’t store a recovery copy. Save your work before leaving.");
		}
		// Read synchronously while the editor still exists. Keep only the newest
		// waiting snapshot if the preceding transaction is slow.
		const waiting = entry.queued !== undefined;
		try {
			entry.queued = { text: entry.read(), updated: Date.now() };
			entry.dirty = false;
		} catch {
			failed();
			return;
		}
		if (waiting) return;
		enqueue(
			entry.key,
			async () => {
				const snapshot = entry.queued;
				entry.queued = undefined;
				if (!snapshot || entries.get(entry.path) !== entry) return;
				entry.putStarted = true;
				// A rename can happen while this snapshot waits behind an older put.
				await workspaceStore.put("drafts", entry.key, {
					key: entry.key,
					path: entry.path,
					...snapshot,
				});
				// Two windows can restore the same copy. Never write back to its key,
				// and keep it recoverable until the replacement commits.
				await retireSource(entry);
			},
			failed,
		);
	}

	function schedule(entry: Entry) {
		entry.dirty = true;
		// Throttle rather than debounce: continuous typing still checkpoints.
		entry.timer ??= window.setTimeout(() => checkpoint(entry), 400);
	}

	function track(path: string, read: () => string, existingKey?: string) {
		let entry = entries.get(path);
		if (!entry) {
			entry = {
				key: `${owner}/${++sequence}`,
				path,
				source: existingKey,
				read,
				dirty: true,
			};
			entries.set(path, entry);
			if (existingKey) {
				dismiss(existingKey);
				checkpoint(entry);
				return;
			}
		}
		entry.read = read;
		schedule(entry);
	}

	async function forget(path: string) {
		const entry = entries.get(path);
		if (!entry) return;
		clearTimeout(entry.timer);
		entries.delete(path);
		entry.queued = undefined;
		const deletion = entry.putStarted
			? remove(entry.key)
			: pending.get(entry.key);
		await Promise.all([deletion, retireSource(entry)]);
	}

	function move(path: string, next: string) {
		const entry = entries.get(path);
		if (!entry || path === next) return;
		void forget(next);
		entries.delete(path);
		entry.path = next;
		entries.set(next, entry);
		if (!entry.queued || entry.dirty) {
			entry.dirty = true;
			checkpoint(entry);
		}
	}

	async function drain() {
		await Promise.all(pending.values());
		// Closing the window may leave no later visibility change to retry deletes.
		await Promise.all(Array.from(retry, remove));
	}

	const drafts = {
		track,
		forget,
		move,
		has: (path: string) => entries.has(path),
		flush() {
			for (const key of retry) remove(key);
			for (const entry of entries.values()) checkpoint(entry);
		},
		async discardAll() {
			const discarded = Promise.all(Array.from(entries.keys(), forget));
			await drain();
			return discarded;
		},
	};
	return { owner, drafts, drain };
}

async function findLiveOwners(
	locks: LockManager,
	rows: Recovery[],
	live: Set<string>,
) {
	try {
		const { held = [], pending = [] } = await locks.query();
		for (const { name, mode } of [...held, ...pending]) {
			if (mode !== "shared" && name?.startsWith(ownerPrefix)) live.add(name);
		}
	} catch {
		// Some webviews allow taking locks but not enumerating them. Probe each
		// owner once, without waiting for other windows or excluding other readers.
		const owners = new Set(rows.map(({ key }) => key.split("/", 1)[0]));
		// A rejected probe must not expose a live owner whose check is still pending.
		const probes = await Promise.allSettled(
			Array.from(owners, async (name) => {
				if (!name.startsWith(ownerPrefix) || live.has(name)) return;
				await locks.request(
					name,
					{ mode: "shared", ifAvailable: true },
					(lock) => {
						if (!lock) live.add(name);
					},
				);
			}),
		);
		const failure = probes.find((probe) => probe.status === "rejected");
		if (failure) throw failure.reason;
	}
}

export function useRecovery(onError: (error: unknown) => void) {
	const [copies, setCopies] = useState<Recovery[]>([]);
	const report = useRef(onError);
	report.current = onError;
	const dismissed = useRef(new Set<string>());
	// Dismissing a prompt alone does not delete its stored copy.
	function dismiss(key: string) {
		if (dismissed.current.has(key)) return;
		dismissed.current.add(key);
		setCopies((old) => old.filter((copy) => copy.key !== key));
	}
	const [{ owner, drafts, drain }] = useState(() =>
		journal((error) => report.current(error), dismiss),
	);

	useEffect(() => {
		let active = true;
		// One lock per live journal, released automatically on a crash. Older
		// snapshots have no owner prefix and remain eligible for recovery.
		let release: (() => void) | undefined;
		const lifetime = new Promise<void>((resolve) => {
			release = resolve;
		});
		let warned = false;
		function isolationError() {
			if (!active || warned) return;
			warned = true;
			report.current("Couldn’t isolate recovery copies from other windows.");
		}
		let locks: LockManager | undefined;
		try {
			locks = navigator.locks;
			locks?.request(owner, () => lifetime).catch(isolationError);
		} catch {
			isolationError();
		}
		async function load() {
			const rows = await workspaceStore.drafts();
			if (!active) return;
			const live = new Set([owner]);
			if (locks && rows.length)
				await findLiveOwners(locks, rows, live).catch(isolationError);
			if (!active) return;
			setCopies(
				rows.filter(
					({ key }) =>
						!live.has(key.split("/", 1)[0]) && !dismissed.current.has(key),
				),
			);
		}
		load().catch(() => {
			if (active) report.current("Local draft recovery is unavailable.");
		});
		const hidden = () => {
			if (document.hidden) drafts.flush();
		};
		document.addEventListener("visibilitychange", hidden);
		window.addEventListener("pagehide", drafts.flush);
		return () => {
			active = false;
			document.removeEventListener("visibilitychange", hidden);
			window.removeEventListener("pagehide", drafts.flush);
			drafts.flush();
			drain().then(() => release?.());
		};
	}, [owner, drafts, drain]);
	return { drafts, copies, dismiss };
}
