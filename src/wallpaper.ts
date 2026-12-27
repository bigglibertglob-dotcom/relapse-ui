import { useEffect, useMemo, useState } from "react";
import { workspaceStore } from "./workspaceStore";

// Preferences contain only this pointer. Backups and editor profiles still get
// the actual image so they can be used independently of the active wallpaper.
export const wallpaperRef = "local:wallpaper";

// All selections share one slot. A read must also wait for any earlier write.
let writes = Promise.resolve();

function isImageData(src: unknown): src is string {
	return (
		typeof src === "string" &&
		/^data:image\/[^;,\s]+(?:;[^,]*)?,[\s\S]/i.test(src)
	);
}

export function useWallpaper(image: string) {
	// Even A → B → A needs a fresh result: B may have replaced the stored image.
	const selection = useMemo(
		() => ({ image, read: image === wallpaperRef, write: isImageData(image) }),
		[image],
	);
	const [result, setResult] = useState<{
		selection: typeof selection;
		src: string;
		error: string;
	}>();

	useEffect(() => {
		setResult(undefined);
		const { read, write, image } = selection;
		if (!read && !write) return;

		let current = true;
		function finish(src: string, error = "") {
			if (current) setResult({ selection, src, error });
		}
		async function sync() {
			if (!current) return;
			if (read) {
				const src = await workspaceStore.get("images", "wallpaper");
				if (isImageData(src)) finish(src);
				else
					finish(
						"",
						"The saved wallpaper is missing or invalid. Choose another image.",
					);
			} else {
				// Covers both new uploads and legacy data URLs in preferences.
				await workspaceStore.put("images", "wallpaper", image);
				finish(image);
			}
		}
		const task = writes.then(sync).catch(() => {
			finish(
				read ? "" : image,
				read
					? "Couldn’t read the saved wallpaper. Check local storage."
					: "Couldn’t save the wallpaper. Free up local storage or choose a smaller image.",
			);
		});
		if (write) writes = task;
		return () => {
			current = false;
		};
	}, [selection]);

	const settled = result?.selection === selection ? result : undefined;
	const invalid = !selection.write && /^data:/i.test(image);
	const src = selection.read || invalid ? "" : image;
	// Persist ref only when !pending && !loading && !error. A failed upload
	// still has its original src for preview, profiles and backups.
	return {
		src: settled?.src ?? src,
		pending: selection.write && !settled,
		loading: selection.read && !settled,
		ref: selection.read || selection.write ? wallpaperRef : src,
		error: invalid ? "Choose a valid wallpaper image." : (settled?.error ?? ""),
	};
}
