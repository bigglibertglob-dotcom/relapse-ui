import { FileCode2, FilePlus2, FolderOpen, Search, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Mark } from "./Mark";
import { base, type Prefs, parent } from "./state";

const shortcuts = [
	["new", FilePlus2, "New script"],
	["open", FileCode2, "Open file…"],
	["folder", FolderOpen, "Open folder…"],
	["accounts", Users, "Launch an account…"],
	["palette", Search, "All commands"],
] as const;

type HomeProps = {
	recent: string[];
	keys: Prefs["keys"];
	go: (key: string) => () => void;
	open: (path: string) => void;
	recovery: ReactNode;
	showHome: boolean;
	setShowHome: (on: boolean) => void;
};

export function Home({
	recent,
	keys,
	go,
	open,
	recovery,
	showHome,
	setShowHome,
}: HomeProps) {
	return (
		<div className="home startPage scroll grow">
			<section className="startContent" aria-label="Workspace home">
				<h1 className="row">
					<Mark size={35} />
					Relapse
				</h1>
				{recovery}
				<div className="startColumns">
					<div>
						<h2>Start</h2>
						{shortcuts.map(([key, Icon, label]) => (
							<button type="button" key={key} onClick={go(key)}>
								<Icon />
								<span className="grow">{label}</span>
								{keys[key] && <kbd>{keys[key]}</kbd>}
							</button>
						))}
					</div>
					<div className="startRecent">
						<h2>Recent</h2>
						{recent.slice(0, 7).map((id) => (
							<button
								type="button"
								key={id}
								title={id}
								onClick={() => open(id)}
							>
								<span>{base(id)}</span>
								<small>{parent(id)}</small>
							</button>
						))}
						{!recent.length && <small>Open a file to see it here.</small>}
					</div>
				</div>
			</section>
			<label>
				<input
					type="checkbox"
					checked={showHome}
					onChange={(e) => setShowHome(e.target.checked)}
				/>
				Show Home at start
			</label>
		</div>
	);
}
