import {
	ArrowRight,
	FilePlus2,
	FolderPlus,
	GitCommitHorizontal,
	Globe,
	Pencil,
	Search,
	X,
} from "lucide-react";
import {
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

// Use native modal focus containment and restore the invoker on dismissal.
function useDialog() {
	const ref = useRef<HTMLDialogElement>(null);
	useLayoutEffect(() => {
		const dialog = ref.current!;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	return ref;
}

export function Popup({
	label,
	close,
	children,
	menu = false,
}: {
	label: string;
	close: () => void;
	children: ReactNode;
	menu?: boolean;
}) {
	const ref = useDialog();
	return (
		<dialog
			className="menuLayer"
			ref={ref}
			aria-label={label}
			onCancel={close}
			onPointerDown={(e) => {
				if (e.target === e.currentTarget) close();
			}}
			onContextMenu={(e) => {
				if (menu) {
					e.preventDefault();
					close();
				}
			}}
			onKeyDown={(e) => {
				if (!menu || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key))
					return;
				e.preventDefault();
				const buttons = [
					...e.currentTarget.querySelectorAll<HTMLButtonElement>(
						"button:not(:disabled)",
					),
				];
				const index = buttons.indexOf(
					document.activeElement as HTMLButtonElement,
				);
				const next =
					e.key === "Home"
						? 0
						: e.key === "End"
							? buttons.length - 1
							: (index + (e.key === "ArrowUp" ? -1 : 1) + buttons.length) %
								buttons.length;
				buttons[next]?.focus();
			}}
		>
			{children}
		</dialog>
	);
}

export type Action = { name: string; hint?: string; run: () => void };
export type Modal =
	| {
			title: string;
			initial?: string;
			placeholder?: string;
			cta?: string;
			icon?: "rename" | "file" | "folder" | "commit" | "url";
			submit: (s: string) => void;
	  }
	| { actions: Action[] };

export function Overlay({ modal, close }: { modal: Modal; close: () => void }) {
	const [q, query] = useState("initial" in modal ? modal.initial || "" : ""),
		[i, index] = useState(0),
		ref = useDialog();
	const palette = "actions" in modal;

	const actions =
		"actions" in modal
			? modal.actions.filter((a) =>
					a.name.toLowerCase().includes(q.toLowerCase()),
				)
			: [];

	useEffect(() => {
		if ("initial" in modal && modal.initial) {
			const input = ref.current?.querySelector("input");
			input?.focus();
			const dot = modal.initial.lastIndexOf(".");
			input?.setSelectionRange(0, dot > 0 ? dot : modal.initial.length);
		}
	}, []);

	useEffect(() => {
		ref.current
			?.querySelector(".selected")
			?.scrollIntoView({ block: "nearest" });
	}, [i, q]);

	function submit() {
		if ("submit" in modal) {
			if (q.trim()) {
				close();
				modal.submit(q.trim());
			}
		} else if (actions[i]) {
			close();
			actions[i].run();
		}
	}

	const PromptIcon =
		"actions" in modal
			? Search
			: modal.icon === "rename" || "initial" in modal
				? Pencil
				: modal.icon === "folder"
					? FolderPlus
					: modal.icon === "commit"
						? GitCommitHorizontal
						: modal.icon === "url"
							? Globe
							: FilePlus2;

	return (
		<dialog
			ref={ref}
			aria-label={palette ? "Command palette" : modal.title}
			className="sheet"
			onCancel={close}
			onPointerDown={(e) => {
				if (e.target === ref.current) close();
			}}
		>
			{"title" in modal && <h3 className="renameTitle">{modal.title}</h3>}
			<div className="row">
				<PromptIcon />
				<input
					aria-label={palette ? "Search commands and files" : modal.title}
					{...(palette
						? {
								role: "combobox",
								"aria-expanded": true,
								"aria-controls": "palette-results",
								"aria-activedescendant": actions[i] ? `result-${i}` : undefined,
								"aria-autocomplete": "list" as const,
							}
						: {})}
					placeholder={
						"title" in modal
							? modal.placeholder || modal.title
							: "Search commands, files and themes…"
					}
					value={q}
					onChange={(e) => {
						query(e.target.value);
						index(0);
					}}
					onKeyDown={(e) => {
						if (e.nativeEvent.isComposing) return;
						if (e.key === "Enter") {
							// WebKit restores Monaco focus while the dialog is closing.
							e.preventDefault();
							submit();
						}
						if (palette && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
							e.preventDefault();
							index(
								(i + (e.key === "ArrowDown" ? 1 : -1) + actions.length) %
									(actions.length || 1),
							);
						}
					}}
				/>
				<button type="button" title="Dismiss" onClick={close}>
					<X />
				</button>
			</div>
			{"actions" in modal ? (
				<>
					<div
						className="scroll"
						id="palette-results"
						role="listbox"
						aria-label="Commands and files"
					>
						{actions.map((a, n) => (
							<button
								type="button"
								role="option"
								id={`result-${n}`}
								aria-selected={i === n}
								tabIndex={-1}
								key={a.name + a.hint + n}
								className={i === n ? "selected" : ""}
								onClick={() => {
									close();
									a.run();
								}}
							>
								<ArrowRight />
								<span className="grow">{a.name}</span>
								<kbd>{a.hint}</kbd>
							</button>
						))}
					</div>
					<div className="paletteStatus" role="status">
						{actions.length ? `${actions.length} results` : "No results"}
					</div>
				</>
			) : (
				<div className="row modalFoot">
					<button type="button" onClick={close}>
						Cancel
					</button>
					<button type="button" className="primary" onClick={submit}>
						{modal.cta || ("initial" in modal ? "Rename" : "Continue")}
					</button>
				</div>
			)}
		</dialog>
	);
}
