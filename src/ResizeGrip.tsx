import {
	type KeyboardEvent,
	type PointerEvent,
	useLayoutEffect,
	useRef,
} from "react";

type Props = {
	mode: "vertical" | "horizontal" | "split";
	value: number;
	min: number;
	max: number;
	reset: number;
	scale: number;
	reverse?: boolean;
	onChange: (value: number) => void;
};

const labels = {
	vertical: "Explorer width",
	horizontal: "Output height",
	split: "Left editor pane width",
};

type Drag = {
	id: number;
	mode: Props["mode"];
	position: number;
	size: number;
	last: number;
};

export function ResizeGrip({
	mode,
	value,
	min,
	max,
	reset,
	scale,
	reverse = false,
	onChange,
}: Props) {
	const drag = useRef<Drag | null>(null);
	const horizontal = mode === "horizontal";
	const split = mode === "split";
	const axis = horizontal ? "clientY" : "clientX";
	const clamp = (n: number) => Math.max(min, Math.min(max, n));
	const current = clamp(value);

	// Rebase external size changes without restarting a drag on its own updates.
	useLayoutEffect(() => {
		const active = drag.current;
		if (active && current !== active.last) {
			active.size = current;
			active.last = current;
		}
	}, [current]);

	function start(e: PointerEvent<HTMLHRElement>) {
		if (drag.current || !e.isPrimary || e.button !== 0) return;
		e.preventDefault();
		e.currentTarget.focus({ preventScroll: true });
		e.currentTarget.setPointerCapture(e.pointerId);
		drag.current = {
			id: e.pointerId,
			mode,
			position: e[axis],
			size: current,
			last: current,
		};
	}

	function move(e: PointerEvent<HTMLHRElement>) {
		const active = drag.current;
		if (!active || active.id !== e.pointerId) return;
		if (active.mode !== mode) return release(e.currentTarget);
		const delta = e[axis] - active.position;
		if (!delta) return;
		let change: number;
		if (split) {
			// The rendered pane width and pointer coordinates already include zoom.
			const width =
				e.currentTarget.parentElement?.getBoundingClientRect().width;
			if (!width) return;
			change = (delta * 100) / width;
		} else {
			change =
				(horizontal || reverse ? -delta : delta) / (scale > 0 ? scale : 1);
		}
		active.position = e[axis];
		active.size += change;
		const next = clamp(active.size);
		if (next === active.last) return;
		active.last = next;
		onChange(next);
	}

	function release(grip: HTMLHRElement) {
		const active = drag.current;
		if (!active) return;
		drag.current = null;
		if (grip.hasPointerCapture(active.id))
			grip.releasePointerCapture(active.id);
	}

	function finish(e: PointerEvent<HTMLHRElement>) {
		if (drag.current?.id !== e.pointerId) return;
		if (e.type === "pointerup") move(e);
		release(e.currentTarget);
	}

	function apply(grip: HTMLHRElement, next: number) {
		release(grip);
		onChange(clamp(next));
	}

	function keyDown(e: KeyboardEvent<HTMLHRElement>) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const step = (split ? 1 : 8) * (e.shiftKey ? 5 : 1) * (reverse ? -1 : 1);
		let next: number;
		if (e.key === (horizontal ? "ArrowUp" : "ArrowRight"))
			next = current + step;
		else if (e.key === (horizontal ? "ArrowDown" : "ArrowLeft"))
			next = current - step;
		else if (e.key === "Home") next = min;
		else if (e.key === "End") next = max;
		else if (e.key === "Enter" || e.key === " ") next = reset;
		else return;
		e.preventDefault();
		apply(e.currentTarget, next);
	}

	return (
		<hr
			className={`grip ${mode}`}
			style={{ touchAction: "none" }}
			tabIndex={0}
			aria-label={labels[mode]}
			aria-orientation={horizontal ? "horizontal" : "vertical"}
			aria-valuemin={min}
			aria-valuemax={max}
			aria-valuenow={current}
			aria-valuetext={`${Math.round(current * 10) / 10}${split ? "%" : " px"}`}
			title="Drag or use arrow keys to resize. Hold Shift for larger steps. Double-click or press Enter to reset."
			onKeyDown={keyDown}
			onDoubleClick={(e) => apply(e.currentTarget, reset)}
			onPointerDown={start}
			onPointerMove={move}
			onPointerUp={finish}
			onPointerCancel={finish}
			onLostPointerCapture={finish}
			onBlur={(e) => release(e.currentTarget)}
		/>
	);
}
