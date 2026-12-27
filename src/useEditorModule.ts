import { useEffect, useState } from "react";

// Only Editor imports Monaco. Keeping its module mounted after the first visit
// preserves undo stacks, pane positions and the in-memory document registry.
type Engine = typeof import("./Editor");

function notReady(): never {
	throw Error("Open the editor and wait for it to finish loading.");
}

const pending = {
	Editor: null,
	model: notReady,
	replaceModelText: notReady,
	insertEditorText: notReady,
	markers: notReady,
	// Before the first editor mount there are no models to rename or release.
	moveModel: () => {},
	dispose: () => {},
};

export function useEditorModule(visible: boolean) {
	const [engine, setEngine] = useState<Engine | null>(null);
	const [loadError, setLoadError] = useState(false);
	useEffect(() => {
		if (!visible || engine || loadError) return;
		let current = true;
		import("./Editor").then(
			module => { if (current) setEngine(module); },
			() => { if (current) setLoadError(true); },
		);
		return () => { current = false; };
	}, [visible, engine, loadError]);
	return {engine: engine ?? pending, loadError, retry: () => setLoadError(false)};
}
