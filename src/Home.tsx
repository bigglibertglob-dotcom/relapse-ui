import {
	ArrowRight,
	Clock3,
	FileCode2,
	FilePlus2,
	Folder,
	FolderOpen,
	Search,
} from "lucide-react";
import { memo, type ReactNode } from "react";
import { Lua } from "./Explorer";
import { Mark } from "./Mark";
import { base, type Doc, type Prefs, parent } from "./state";

const shortcuts = [
	["new", FilePlus2, "New script"],
	["open", FileCode2, "Open script"],
	["folder", FolderOpen, "Open folder"],
] as const;

type HomeProps = {
	version: string;
	root: string;
	doc?: Doc;
	tabCount: number;
	recent: string[];
	keys: Prefs["keys"];
	go: (key: string) => () => void;
	open: (path: string) => void;
	recovery: ReactNode;
	children: ReactNode;
};

const WorkspaceArt = memo(function WorkspaceArt() {
	return (
		<svg
			className="welcomeArt"
			viewBox="0 0 560 144"
			preserveAspectRatio="none"
			aria-hidden="true"
		>
			{Array.from({ length: 22 }, (_, i) => (
				<path
					key={`wave-${i}`}
					d={`M-8 ${98 + i * 4} C102 ${96 - i * 4} 130 ${-46 + i * 8} 238 ${64 + i * 3} S414 ${162 - i * 9} 568 ${6 + i * 5}`}
				/>
			))}
		</svg>
	);
});

export function Home({
	version,
	root,
	doc,
	tabCount,
	recent,
	keys,
	go,
	open,
	recovery,
	children,
}: HomeProps) {
	const folder = base(root.replace(/[\\/]+$/, "")) || root;
	return (
		<div className="home scroll homePage">
			<section className="welcome" aria-label="Workspace home">
				<div className="welcomeTitle row">
					<WorkspaceArt />
					<Mark size={48} />
					<div className="grow">
						<h1 className="row">
							Relapse <small>{version}</small>
						</h1>
						<p className="row">
							<Folder />
							<span title={root}>{folder}</span>
							<i />
							{tabCount === 1 ? "1 open tab" : `${tabCount} open tabs`}
						</p>
					</div>
					<button
						className="resume"
						type="button"
						onClick={go("editor")}
						title={doc?.id ?? "Open editor"}
					>
						<span className="grow">
							{doc ? "Continue editing" : "Open editor"}
							{doc && (
								<small className="row">
									<span>{base(doc.id)}</span>
									{doc.dirty && <b>Unsaved</b>}
								</small>
							)}
						</span>
						<ArrowRight />
					</button>
				</div>
				{recovery}
				<div className="welcomeContent">
					<div className="homeActions">
						<h2>Quick actions</h2>
						{shortcuts.map(([key, Icon, label]) => (
							<button type="button" key={key} onClick={go(key)}>
								<Icon />
								<span className="grow">{label}</span>
								{keys[key] && <kbd>{keys[key]}</kbd>}
							</button>
						))}
					</div>
					<div className="homeRecents">
						<div className="homeRecentHeading row">
							<h2 className="grow">Recent files</h2>
							<button type="button" onClick={go("palette")}>
								<Search /> Find a file <kbd>{keys.palette}</kbd>
							</button>
						</div>
						{recent.length ? (
							recent.map((id) => (
								<button
									type="button"
									key={id}
									title={id}
									className="recentFile"
									onClick={() => open(id)}
								>
									<span className="recentIcon">
										<Lua id={id} />
									</span>
									<span className="recentLabel grow">
										<span>{base(id)}</span>
										<small dir="rtl">
											<bdi dir="ltr">{parent(id)}</bdi>
										</small>
									</span>
									<ArrowRight />
								</button>
							))
						) : (
							<div className="homeEmpty">
								<Clock3 />
								<p>Files you open will appear here.</p>
							</div>
						)}
					</div>
				</div>
				<div className="row homeLinks">{children}</div>
			</section>
		</div>
	);
}
