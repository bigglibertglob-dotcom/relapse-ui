import { useLayoutEffect, useRef } from "react";

/** Keeps one function identity, so memoized panels only redraw for new data. */
export function useStable<A extends unknown[], R>(fn: (...args: A) => R) {
	const latest = useRef(fn);
	latest.current = fn;
	return useRef((...args: A) => latest.current(...args)).current;
}

/** A marker that slides to the sibling matching `target`, e.g. the open tab. */
export function Glider({
	className,
	target,
	watch,
}: {
	className: string;
	target: string;
	watch: unknown;
}) {
	const ref = useRef<HTMLElement>(null);
	useLayoutEffect(() => {
		const el = ref.current;
		const bar = el?.parentElement;
		if (!el || !bar) return;
		const place = () => {
			const to = bar.querySelector<HTMLElement>(":scope > " + target);
			el.classList.toggle("shown", !!to);
			if (!to) return;
			el.style.width = to.offsetWidth + "px";
			el.style.transform = `translateX(${to.offsetLeft}px)`;
		};
		place();
		const sizes = new ResizeObserver(place);
		for (const child of bar.children) if (child !== el) sizes.observe(child);
		return () => sizes.disconnect();
	}, [target, watch]);
	return <i aria-hidden="true" className={"glider " + className} ref={ref} />;
}

const editable = (node: EventTarget | null) =>
	(node instanceof Element ? node : (node as Node | null)?.parentElement)?.closest(
		"input, textarea, [contenteditable=true], .monaco-editor",
	);

/** Interface text is not selectable; fields and the code editor still are. */
export function guardSelection() {
	document.addEventListener("selectstart", (e) => {
		if (!editable(e.target)) e.preventDefault();
	});
	document.addEventListener("dragstart", (e) => {
		if (!editable(e.target)) e.preventDefault();
	});
	document.addEventListener("keydown", (e) => {
		if (
			(e.ctrlKey || e.metaKey) &&
			e.key.toLowerCase() === "a" &&
			!editable(e.target)
		)
			e.preventDefault();
	});
}

/** Some webviews draw scrollbars over the content; CSS then reserves a lane. */
export function detectScrollbars() {
	const probe = document.createElement("div");
	probe.className = "scroll";
	probe.style.cssText =
		"position:absolute;width:60px;height:60px;overflow:scroll;visibility:hidden";
	document.body.append(probe);
	document.documentElement.classList.toggle(
		"overlay-bars",
		probe.offsetWidth === probe.clientWidth,
	);
	probe.remove();
}
