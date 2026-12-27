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
import { useEffect, useRef, useState } from "react";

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
		ref = useRef<HTMLDialogElement>(null);

	const actions =
		"actions" in modal
			? modal.actions.filter((a) =>
					a.name.toLowerCase().includes(q.toLowerCase()),
				)
			: [];

	useEffect(() => {
		ref.current?.showModal();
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
	}, [i]);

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
					ref={(el) => {
						el?.focus();
					}}
					placeholder={
						"title" in modal
							? modal.placeholder || modal.title
							: "Search commands and files…"
					}
					value={q}
					onChange={(e) => {
						query(e.target.value);
						index(0);
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter") submit();
						if (e.key === "ArrowDown" || e.key === "ArrowUp") {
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
				<div className="scroll">
					{actions.map((a, n) => (
						<button
							type="button"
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
					{!actions.length && <p className="mutedEmpty">No results</p>}
				</div>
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
