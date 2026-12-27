import { Code2, Copy, Eye, Plus, RefreshCw, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as io from "./io";
import {
	age,
	type Filter,
	mergeItems,
	type ScriptItem,
	scriptFilename,
	type Sort,
	type Source,
	sourceNames,
} from "./scripts";

type Props = {
	source: Source;
	openCode: (filename: string, code: string, origin: string) => void;
	insertCode: (code: string) => void;
	copy: (code: string) => void;
	notify: (msg: string, kind?: string) => void;
};

const SORTS: [Sort, string][] = [
	["views", "Most viewed"],
	["likes", "Most liked"],
	["newest", "Newest"],
];
const FILTERS: [Filter, string][] = [
	["verified", "Verified"],
	["keyless", "No key"],
	["universal", "Any game"],
	["unpatched", "Hide patched"],
];

const message = (e: unknown) => String(e).replace(/^Error: /, "");

function Icon({ item }: { item: ScriptItem }) {
	const [failed, fail] = useState(false);
	return (
		<span className="hubIcon">
			{item.icon && !failed ? (
				<img
					src={item.icon}
					alt=""
					loading="lazy"
					decoding="async"
					referrerPolicy="no-referrer"
					onError={() => fail(true)}
				/>
			) : (
				<Code2 />
			)}
		</span>
	);
}

/** Mount with key={source} so each site starts from a clean search. */
export function ScriptHub({
	source,
	openCode,
	insertCode,
	copy,
	notify,
}: Props) {
	const [query, setQuery] = useState("");
	const [term, setTerm] = useState("");
	const [sort, setSort] = useState<Sort>("views");
	const [filters, setFilters] = useState<Filter[]>([]);
	const [items, setItems] = useState<ScriptItem[]>([]);
	const [page, setPage] = useState(1);
	const [pages, setPages] = useState(1);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [fetching, setFetching] = useState("");
	const request = useRef(0);
	const name = sourceNames[source];

	useEffect(() => {
		const timer = window.setTimeout(() => setTerm(query.trim()), 450);
		return () => clearTimeout(timer);
	}, [query]);

	async function load(next: number) {
		const id = ++request.current;
		setLoading(true);
		setError("");
		if (next === 1) setItems([]);
		try {
			const result = await io.scriptList(source, term, next, sort, filters);
			if (id !== request.current) return;
			setItems((old) =>
				next === 1 ? mergeItems([], result.items) : mergeItems(old, result.items),
			);
			setPage(next);
			setPages(result.pages);
		} catch (e) {
			if (id === request.current) setError(message(e));
		} finally {
			if (id === request.current) setLoading(false);
		}
	}

	useEffect(() => {
		load(1);
		return () => {
			request.current++;
		};
	}, [source, term, sort, filters]);

	async function use(item: ScriptItem, action: (code: string) => void) {
		setFetching(item.key);
		try {
			action(await io.scriptText(item.source, item.reference));
		} catch (e) {
			notify(message(e), "Error");
		} finally {
			setFetching("");
		}
	}

	return (
		<>
			<div className="row onlineFilters">
				<label className="input grow">
					<Search />
					<input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") setTerm(query.trim());
						}}
						placeholder={`Search ${name} by script or game…`}
					/>
				</label>
				<div className="row pillRow">
					{SORTS.map(([id, label]) => (
						<button
							key={id}
							type="button"
							aria-pressed={sort === id}
							className={sort === id ? "selected" : ""}
							onClick={() => setSort(id)}
						>
							{label}
						</button>
					))}
				</div>
			</div>
			{source === "scriptblox" && (
				<div className="row pillRow hubFilters">
					{FILTERS.map(([id, label]) => {
						const on = filters.includes(id);
						return (
							<button
								key={id}
								type="button"
								aria-pressed={on}
								className={on ? "selected" : ""}
								onClick={() =>
									setFilters(
										on ? filters.filter((f) => f !== id) : [...filters, id],
									)
								}
							>
								{label}
							</button>
						);
					})}
				</div>
			)}

			<div className="cardGrid hubGrid" aria-busy={loading}>
				{items.map((item) => (
					<div key={item.key} className="scriptCard hubCard">
						<div className="row hubHead">
							<Icon item={item} />
							<div className="grow">
								<b title={item.title}>{item.title}</b>
								<small className="hubGame" title={item.game}>
									{item.game}
								</small>
							</div>
						</div>
						<div className="row hubMeta">
							<Eye />
							<span>{item.views.toLocaleString("en-US")}</span>
							<span>{age(item.created)}</span>
						</div>
						<div className="row tagRow">
							{item.badges.map((badge) => (
								<span key={badge} className="tag" data-badge={badge}>
									{badge}
								</span>
							))}
						</div>
						<div className="row cardActions">
							<button
								type="button"
								className="primary"
								disabled={!!fetching}
								onClick={() =>
									use(item, (code) =>
										openCode(scriptFilename(item.title), code, name),
									)
								}
							>
								<Code2 />
								{fetching === item.key ? "Opening…" : "Open in tab"}
							</button>
							<button
								type="button"
								disabled={!!fetching}
								onClick={() => use(item, insertCode)}
							>
								<Plus />
								Insert
							</button>
							<button
								type="button"
								title="Copy script"
								disabled={!!fetching}
								onClick={() => use(item, copy)}
							>
								<Copy />
							</button>
						</div>
					</div>
				))}
			</div>

			{error && (
				<div className="row hubState" role="alert">
					<span className="grow">{error}</span>
					<button
						type="button"
						onClick={() => load(items.length ? page + 1 : 1)}
					>
						<RefreshCw />
						Try again
					</button>
				</div>
			)}
			{loading && <p className="mutedEmpty">Loading {name}…</p>}
			{!loading && !error && !items.length && (
				<p className="mutedEmpty">
					No scripts match. Try another word or turn off a filter.
				</p>
			)}
			{!loading && !error && page < pages && items.length > 0 && (
				<div className="row hubMore">
					<button type="button" onClick={() => load(page + 1)}>
						Load more
					</button>
				</div>
			)}
			<p className="hubCredit">
				{source === "scriptblox"
					? "Powered by ScriptBlox.com"
					: "Scripts from rscripts.net"}
				. Written by strangers and not checked by Relapse. Opening one only
				shows its text.
			</p>
		</>
	);
}
