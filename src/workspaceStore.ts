import type { Prefs } from "./state";

export type Recovery = { key: string; path: string; text: string; updated: number };
type Records = {
	drafts: Recovery;
	profiles: Partial<Prefs>;
	images: string;
};
type Store = keyof Records;

let opening: Promise<IDBDatabase> | undefined;

function database() {
	if (!opening) {
		const attempt = new Promise<IDBDatabase>((resolve, reject) => {
			let blocked = false;
			const request = indexedDB.open("relapse-workspace", 1);
			request.onupgradeneeded = () => {
				for (const name of ["drafts", "profiles", "images"]) {
					if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
				}
			};
			request.onblocked = () => {
				blocked = true;
				reject(Error("Close other workspace windows and try again."));
			};
			request.onerror = () => reject(request.error);
			request.onsuccess = () => {
				const db = request.result;
				if (blocked) return db.close();
				db.onclose = db.onversionchange = () => {
					db.close();
					if (opening === attempt) opening = undefined;
				};
				resolve(db);
			};
		}).catch(error => {
			if (opening === attempt) opening = undefined;
			throw error;
		});
		opening = attempt;
	}
	return opening;
}

// An individual request can succeed even if the transaction later runs out of space.
async function transaction<T>(name: Store, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
	const db = await database();
	return new Promise<T>((resolve, reject) => {
		const tx = db.transaction(name, mode);
		const request = run(tx.objectStore(name));
		tx.oncomplete = () => resolve(request.result);
		tx.onabort = () => reject(tx.error ?? Error("Local storage transaction cancelled."));
	});
}

export const workspaceStore = {
	get<S extends Store>(store: S, key: string): Promise<Records[S] | undefined> {
		return transaction(store, "readonly", s => s.get(key));
	},
	put<S extends Store>(store: S, key: string, value: Records[S]) {
		return transaction(store, "readwrite", s => s.put(value, key));
	},
	remove(store: Store, key: string) {
		return transaction(store, "readwrite", s => s.delete(key));
	},
	async profiles() {
		const keys = await transaction("profiles", "readonly", s => s.getAllKeys());
		return keys.map(String).sort((a,b) => a.localeCompare(b));
	},
	// Check and write in one transaction so two windows cannot both create
	// a profile with the same name, including a case-only difference.
	async saveProfile(label: string, profile: Partial<Prefs>, update: boolean) {
		let conflict = "";
		await transaction("profiles", "readwrite", store => {
			const request = store.getAllKeys();
			request.onsuccess = () => {
				if (update && !request.result.includes(label)) conflict = "Profile no longer exists.";
				else if (!update && request.result.some(key => String(key).toLowerCase() === label.toLowerCase())) conflict = "That profile name is already in use.";
				else store.put(profile, label);
			};
			return request;
		});
		if (conflict) throw Error(conflict);
	},
	async drafts(): Promise<Recovery[]> {
		const rows: Recovery[] = await transaction("drafts", "readonly", s => s.getAll());
		return rows.filter(row => row && typeof row.key === "string" && typeof row.path === "string" && typeof row.text === "string" && Number.isFinite(new Date(row.updated).getTime())).sort((a,b) => b.updated - a.updated);
	},
};
