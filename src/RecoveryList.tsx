import { useId } from "react";
import { base, parent } from "./state";
import type { Recovery } from "./workspaceStore";
import "./recoveryList.css";

type RecoveryListProps = {
	copies: Recovery[];
	restore: (copy: Recovery) => void;
	discard: (copy: Recovery) => void;
};

const timestamp = new Intl.DateTimeFormat(undefined, {
	dateStyle: "medium",
	timeStyle: "short",
});

export function RecoveryList({ copies, restore, discard }: RecoveryListProps) {
	const heading = useId();
	if (!copies.length) return null;

	return (
		<div className="recoveryList">
			<h3 id={heading}>Recovered drafts</h3>
			<ul aria-labelledby={heading}>
				{copies.map((copy, index) => {
					const name = base(copy.path);
					const directory = copy.path.startsWith("untitled:")
						? "Unsaved"
						: parent(copy.path);
					const updated = new Date(copy.updated);
					const details = `${heading}-${index}`;
					return (
						<li key={copy.key}>
							<div className="recoveryFile" title={copy.path}>
								<span>{name}</span>
								<div className="recoveryMeta" id={details}>
									<time dateTime={updated.toISOString()} title={updated.toLocaleString()}>
										{timestamp.format(updated)}
									</time>
									{directory && <span>· {directory}</span>}
								</div>
							</div>
							<div className="recoveryActions">
								<button
									type="button"
									className="restoreCopy"
									aria-label={`Restore as copy: ${name}`}
									aria-describedby={details}
									onClick={() => restore(copy)}
								>
									Restore as copy
								</button>
								<button
									type="button"
									className="discardCopy"
									aria-label={`Discard ${name}`}
									aria-describedby={details}
									onClick={() => discard(copy)}
								>
									Discard
								</button>
							</div>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
