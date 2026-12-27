/** The Relapse logo: white on dark gray, trading colors on hover. */
export function Mark({
	size = 26,
	onClick,
}: {
	size?: number;
	onClick?: () => void;
}) {
	const art = (
		<svg aria-hidden="true" viewBox="0 0 10000 8315.24">
			<path d="M0 1498.91v4910.54l1807.46 1905.79V4871.19h1390.57z" />
			<path d="M0 0l1454.59 1533.86c1664.49 0 3328.96.23 4993.44.23 492.79 0 901.5 408.71 901.5 901.5 0 492.8-408.7 901.51-901.5 901.51H3164.58l2361.26 2489.87h-.01l2359.72 2488.27h2114.44l-3280.67-3459.39c1213.11-136.03 2164.29-1172.37 2164.29-2420.26C8883.61 1117.33 7795.64 0 6465.65 0z" />
		</svg>
	);
	const style = { "--mark": size + "px" } as React.CSSProperties;
	return onClick ? (
		<button
			type="button"
			className="mark"
			style={style}
			title="Relapse home"
			onClick={onClick}
		>
			{art}
		</button>
	) : (
		<span className="mark" style={style}>
			{art}
		</span>
	);
}
