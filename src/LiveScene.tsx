import { memo, useEffect, useRef } from "react";
import type { Scene } from "./themes";

// Reuse a tiny monochrome tile. Changing the slider only changes its opacity.
let grain: string | undefined;
export function FilmGrain({ strength }: { strength: number }) {
	if (!grain) {
		const tile = document.createElement("canvas");
		tile.width = tile.height = 160;
		const ctx = tile.getContext("2d");
		if (!ctx) return null;
		const data = ctx.createImageData(160, 160);
		for (let i = 0; i < data.data.length; i += 4) {
			const value = Math.random() > 0.5 ? 255 : 0;
			data.data.set([value, value, value, Math.random() * 255], i);
		}
		ctx.putImageData(data, 0, 0);
		grain = tile.toDataURL();
	}
	return (
		<div
			className="filmGrain"
			aria-hidden="true"
			style={{ backgroundImage: `url(${grain})`, opacity: strength * 0.0011 }}
		/>
	);
}

const circle = 2 * Math.PI;
const wrap = (n: number) => n - Math.floor(n);

function paint(
	ctx: CanvasRenderingContext2D,
	scene: Scene,
	w: number,
	h: number,
	t: number,
) {
	ctx.clearRect(0, 0, w, h);
	function glow(
		x: number,
		y: number,
		radius: number,
		color: string,
		alpha: number,
	) {
		const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
		grad.addColorStop(0, color);
		grad.addColorStop(1, color + "00");
		ctx.fillStyle = grad;
		ctx.globalAlpha = alpha;
		ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
	}
	function line(x: number, y: number, x2: number, y2: number) {
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x2, y2);
		ctx.stroke();
	}
	if (scene === "Aurora" || scene === "Bloom") {
		const colors =
			scene === "Aurora"
				? ["#69f5df", "#88aaff", "#8f76ff"]
				: ["#f16d91", "#ffaf82", "#de5bc6"];
		for (const [i, color] of colors.entries()) {
			glow(
				w * (0.5 + 0.4 * Math.sin(t * 0.19 + i * 2)),
				h * (0.45 + 0.42 * Math.cos(i * 3 + t * 0.15)),
				Math.max(w, h) * 0.51,
				color,
				0.52,
			);
		}
		return;
	}
	if (scene === "Deep Tide") {
		for (let i = 0; i < 5; i++) {
			ctx.fillStyle = i % 2 ? "#36c9ec" : "#4b8be5";
			ctx.globalAlpha = 0.18;
			ctx.beginPath();
			ctx.moveTo(0, h);
			for (let x = 0; x <= w + 10; x += 10) {
				const phase = (x / w) * 6 + i * 1.2;
				ctx.lineTo(
					x,
					h *
						(0.39 +
							i * 0.105 +
							0.054 * Math.sin(phase + t * 0.34) +
							0.03 * Math.sin(phase * 2 - t * 0.42)),
				);
			}
			ctx.lineTo(w, h);
			ctx.fill();
		}
		return;
	}
	if (scene === "Synthwave") {
		const horizon = h * 0.56;
		const r = Math.min(w * 0.15, h * 0.205);
		glow(w / 2, horizon, r * 2.6, "#ed49b6", 0.42);
		const sun = ctx.createLinearGradient(0, horizon - r, 0, horizon);
		sun.addColorStop(0, "#ffb15b");
		sun.addColorStop(1, "#ff4ec8");
		ctx.save();
		ctx.beginPath();
		ctx.arc(w / 2, horizon, r, Math.PI, circle);
		ctx.clip();
		ctx.fillStyle = sun;
		ctx.globalAlpha = 0.76;
		for (let i = 0; i < 14; i++)
			ctx.fillRect(
				w / 2 - r,
				horizon - r + (i * r) / 14,
				r * 2,
				(r / 14) * (1 - i * 0.053),
			);
		ctx.restore();
		ctx.strokeStyle = "#cc65ff";
		ctx.globalAlpha = 0.58;
		for (let i = -19; i <= 19; i++)
			line(w / 2 + (i * w) / 36, horizon, w / 2 + (i * w) / 7, h);
		for (let i = 0; i < 13; i++) {
			const y = horizon + (h - horizon) * ((i + wrap(t * 0.55)) / 13) ** 2;
			line(0, y, w, y);
		}
		return;
	}
	if (scene === "Nebula") {
		glow(
			w * 0.65,
			h * (0.5 + 0.16 * Math.sin(t * 0.14)),
			w * 0.44,
			"#875acc",
			0.38,
		);
		glow(w * 0.28, h * 0.32, h * 0.45, "#3863be", 0.34);
	}
	const count =
		scene === "Monsoon"
			? 112
			: scene === "Nebula"
				? 200
				: scene === "Still Water"
					? 11
					: 48;
	const nodes: [number, number][] = [];
	ctx.font = "12px monospace";
	// Stable seeds keep the same distribution on resize and frame-rate changes.
	for (let i = 1; i <= count; i++) {
		const a = wrap(i * 0.61803399);
		const b = wrap(Math.sin(i * 12.9898) * 43758.5453);
		const z = wrap(i * 0.41421356);
		const phase = t * (0.65 + z) + i;
		const x = a * w,
			y = b * h;
		const pulse = 0.55 + 0.45 * Math.sin(phase);
		switch (scene) {
			case "Mainframe": {
				const head = wrap(b + t * (0.04 + 0.075 * z)) * (h + 210);
				ctx.fillStyle = "#68ffab";
				for (let k = 0; k < 15; k++) {
					ctx.globalAlpha = (1 - k / 15) * 0.83;
					const glyph = "01ABCDEF{}<>:/+="[
						(Math.floor(head / 14) - k + i * 17) % 16
					];
					ctx.fillText(glyph, x, head - k * 14);
				}
				break;
			}
			case "Monsoon": {
				const drop = wrap(b + t * (0.45 + 0.6 * z)) * (h + 50);
				const left = wrap(a + (drop * 0.13) / w) * w;
				ctx.strokeStyle = "#b6d4ff";
				ctx.globalAlpha = 0.26 + 0.46 * z;
				line(left, drop, left - 4 * z - 1, drop - 8 - 26 * z);
				break;
			}
			case "Still Water": {
				const age = wrap(b + t * 0.16);
				ctx.strokeStyle = "#7cfff5";
				for (let k = 0; k < 3; k++) {
					const radius = age * 95 - 12 * k;
					if (radius < 0) continue;
					ctx.globalAlpha = (1 - age) * 0.85;
					ctx.beginPath();
					ctx.ellipse(x, z * h, radius, radius * 0.32, 0, 0, circle);
					ctx.stroke();
				}
				break;
			}
			case "Lattice": {
				const px = x + Math.sin(phase * 0.3) * 32,
					py = y + Math.cos(phase * 0.38) * 25;
				ctx.strokeStyle = "#80beff";
				for (const [ox, oy] of nodes) {
					const distance = Math.hypot(px - ox, py - oy);
					if (distance > 190) continue;
					ctx.globalAlpha = 0.83 * (1 - distance / 190);
					line(px, py, ox, oy);
				}
				glow(px, py, 4, "#9edbff", 1);
				nodes.push([px, py]);
				break;
			}
			case "Inferno":
			case "Firefly": {
				const fire = scene === "Inferno";
				const px = x + Math.sin(phase * 0.5) * 28;
				const py = fire
					? wrap(b - t * (0.042 + z * 0.053)) * h
					: y + Math.cos(phase * 0.37) * 34;
				glow(px, py, 12 + z * 27, fire ? "#ff5712" : "#a6fa4d", pulse * 0.45);
				glow(px, py, 2 + z * 5, fire ? "#ffba4e" : "#f5ff91", pulse);
				break;
			}
			case "Nebula":
				glow(x, y, 1.4 + z * 2.6, "#efdeff", pulse);
				break;
			case "Arctic":
			case "Sakura": {
				const petal = scene === "Sakura";
				const r = petal ? 5 + z * 6 : 1 + z * 2;
				ctx.fillStyle = petal ? "#ffaccf" : "#e1f5ff";
				ctx.globalAlpha = 0.28 + z * 0.63;
				ctx.beginPath();
				ctx.ellipse(
					wrap(a + t * 0.012) * w + Math.sin(phase) * 18,
					wrap(b + t * (0.023 + 0.032 * z)) * (h + 30) - 15,
					r,
					petal ? r * (0.22 + 0.34 * pulse) : r,
					phase * 0.62,
					0,
					circle,
				);
				ctx.fill();
				break;
			}
		}
	}
}

export const LiveScene = memo(function LiveScene({
	scene,
	strength,
}: {
	scene: Scene;
	strength: number;
}) {
	const ref = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		const canvas = ref.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
		let frame = 0,
			last = 0,
			time = 0;
		function draw() {
			if (ctx && canvas) paint(ctx, scene, canvas.width, canvas.height, time);
		}
		function resize() {
			if (!canvas) return;
			const ratio = Math.min(
				1,
				1600 / window.innerWidth,
				1000 / window.innerHeight,
			);
			canvas.width = Math.round(window.innerWidth * ratio);
			canvas.height = Math.round(window.innerHeight * ratio);
			draw();
		}
		function tick(now: number) {
			if (now - last >= 40) {
				time += Math.min(0.1, (now - last) / 1000);
				last = now;
				draw();
			}
			frame = requestAnimationFrame(tick);
		}
		function sync() {
			cancelAnimationFrame(frame);
			if (!document.hidden && document.hasFocus() && !reduced.matches)
				frame = requestAnimationFrame(tick);
		}
		resize();
		sync();
		window.addEventListener("resize", resize);
		window.addEventListener("focus", sync);
		window.addEventListener("blur", sync);
		document.addEventListener("visibilitychange", sync);
		reduced.addEventListener("change", sync);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("resize", resize);
			window.removeEventListener("focus", sync);
			window.removeEventListener("blur", sync);
			document.removeEventListener("visibilitychange", sync);
			reduced.removeEventListener("change", sync);
		};
	}, [scene]);
	return (
		<div className="liveBackdrop" aria-hidden="true">
			<canvas
				inert
				className="liveScene"
				ref={ref}
				style={{ opacity: strength / 100 }}
			/>
		</div>
	);
});
