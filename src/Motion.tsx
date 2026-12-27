import { useEffect, useLayoutEffect, useRef } from "react";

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

/** Run after the child editor's model and view-state effects, never on typing. */
export function useTabMotion(
	active: string,
	ids: string[],
	mode: string,
	still: boolean,
) {
	const selected = useRef<HTMLDivElement>(null);
	const previous = useRef({ active, ids });
	// Sample the order on switches. Dirty-state updates shouldn't interrupt a fade.
	useEffect(() => {
		const last = previous.current;
		previous.current = { active, ids };
		if (still || mode === "off" || !active || active === last.active) return;

		// Closing the active tab removes it from the new order. A rename has
		// no common order, so it shouldn't look like a switch.
		const order = ids.includes(last.active) ? ids : last.ids;
		const from = order.indexOf(last.active);
		const to = order.indexOf(active);
		if (from < 0 || to < 0) return;

		const container = selected.current;
		const pane = container?.querySelector<HTMLElement>(":scope > .pane");
		if (
			!container ||
			!pane ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		const clear = (event?: AnimationEvent) => {
			if (
				event &&
				(event.target !== pane || event.animationName !== "tabReveal")
			)
				return;
			pane.removeEventListener("animationend", clear);
			delete container.dataset.tabFrom;
		};
		container.dataset.tabFrom = to > from ? "right" : "left";
		// React can switch the model twice before the previous animation ends.
		// Restart only the pane's decoration, never Monaco's own animations.
		for (const animation of pane.getAnimations()) {
			if (
				"animationName" in animation &&
				(animation.animationName === "tabReveal" ||
					animation.animationName === "tabSweep")
			) {
				animation.currentTime = 0;
			}
		}
		pane.addEventListener("animationend", clear);
		return clear;
	}, [active, mode, still]);
	return selected;
}

const editable = (node: EventTarget | null) =>
	(node instanceof Element
		? node
		: (node as Node | null)?.parentElement
	)?.closest(
		"input, textarea, [contenteditable=true], .monaco-editor, .messages .line div",
	);

/** Interface text is not selectable; fields, console output and the code editor still are. */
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
