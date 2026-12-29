import { memo, useEffect, useRef } from "react";
import type { Prefs } from "./state";
import { type HolidayKind, type ThemeDef, wallpapers } from "./themes";

type Props = {
	p: Prefs;
	theme: ThemeDef;
};

type Particle = {
	x: number;
	y: number;
	r: number;
	vx: number;
	vy: number;
	rot: number;
	vrot: number;
	phase: number;
	alpha: number;
	tint: string;
};

const HOLIDAY_COLORS: Record<Exclude<HolidayKind, "none">, string[]> = {
	winter: ["#ffffff", "#93c5fd", "#60a5fa"],
	sakura: ["#f472b6", "#f9a8d4", "#ec4899"],
	halloween: ["#fb923c", "#c084fc", "#facc15"],
	autumn: ["#ea580c", "#f59e0b", "#dc2626", "#d97706"],
	newyear: ["#fde047", "#facc15", "#cbd5e1"],
};

const STAMP_SIZE = 32;
const STAMP_RADIUS = 10;

function stamp(kind: Exclude<HolidayKind, "none">, tint: string) {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = STAMP_SIZE;
	const ctx = canvas.getContext("2d");
	if (!ctx) return canvas;
	const r = STAMP_RADIUS;
	ctx.translate(STAMP_SIZE / 2, STAMP_SIZE / 2);
	ctx.fillStyle = tint;
	ctx.beginPath();
	if (kind === "winter" || kind === "halloween")
		ctx.arc(0, 0, r * 0.65, 0, Math.PI * 2);
	else if (kind === "sakura" || kind === "autumn")
		ctx.ellipse(0, 0, r * 1.15, r * 0.58, 0, 0, Math.PI * 2);
	else
		for (let k = 0; k < 8; k++) {
			const reach = k % 2 === 0 ? r * 1.5 : r * 0.45;
			const angle = (k * Math.PI) / 4;
			ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
		}
	ctx.fill();
	return canvas;
}

export const Backdrop = memo(function Backdrop({ p, theme }: Props) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const holidayKind: HolidayKind =
		theme.holiday && theme.holiday !== "none"
			? theme.holiday
			: p.bgMode === "holiday"
				? "winter"
				: "none";

	const runFx =
		holidayKind !== "none" &&
		p.holidayFx &&
		p.motion &&
		!p.reduce &&
		!p.perfMode &&
		p.animPreset !== "off";

	useEffect(() => {
		if (!runFx) return;
		const kind = holidayKind as Exclude<HolidayKind, "none">;
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		const count =
			p.holidayIntensity === "festive"
				? 56
				: p.holidayIntensity === "subtle"
					? 18
					: 34;
		const palette = HOLIDAY_COLORS[kind];
		let w = 0;
		let h = 0;
		let dpr = 1;

		function resize() {
			if (!canvas) return;
			dpr = Math.min(window.devicePixelRatio || 1, 1.5);
			w = window.innerWidth;
			h = window.innerHeight;
			canvas.width = Math.max(1, Math.floor(w * dpr));
			canvas.height = Math.max(1, Math.floor(h * dpr));
			ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
		}
		resize();

		const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
			x: Math.random() * w,
			y: Math.random() * h,
			r:
				holidayKind === "newyear"
					? 1.4 + Math.random() * 2.4
					: 2.2 + Math.random() * 4.2,
			vx:
				holidayKind === "sakura"
					? 0.35 + Math.random() * 0.65
					: (Math.random() - 0.5) * 0.5,
			vy:
				holidayKind === "halloween" || holidayKind === "newyear"
					? -(0.22 + Math.random() * 0.45)
					: 0.42 + Math.random() * 0.85,
			rot: Math.random() * Math.PI * 2,
			vrot: (Math.random() - 0.5) * 0.03,
			phase: Math.random() * Math.PI * 2,
			alpha: 0.32 + Math.random() * 0.52,
			tint: palette[idx % palette.length],
		}));

		// Each shape is drawn once, then stamped. Only the small squares that
		// changed are cleared, so the window behind is not repainted.
		const stamps = new Map(palette.map((tint) => [tint, stamp(kind, tint)]));
		const reach = 13;
		let timer = 0;
		let raf = 0;
		let t = 0;
		let resumeAt = 0;

		const tick = () => {
			raf = 0;
			timer = window.setTimeout(next, 33);
			if (performance.now() < resumeAt) return;
			t += 0.032;
			for (const pt of particles)
				ctx.clearRect(pt.x - reach, pt.y - reach, reach * 2, reach * 2);
			for (const pt of particles) {
				pt.x += (pt.vx + Math.sin(t + pt.phase) * 0.32) * 2;
				pt.y += pt.vy * 2;
				pt.rot += pt.vrot * 2;

				if (pt.y > h + 14) {
					pt.y = -10;
					pt.x = Math.random() * w;
				} else if (pt.y < -14) {
					pt.y = h + 10;
					pt.x = Math.random() * w;
				}
				if (pt.x > w + 14) pt.x = -10;
				else if (pt.x < -14) pt.x = w + 10;

				const twinkle =
					kind === "newyear"
						? Math.max(0, 0.45 + 0.55 * Math.sin(t * 2.6 + pt.phase))
						: 1;
				const size = (pt.r / STAMP_RADIUS) * STAMP_SIZE;
				const cos = Math.cos(pt.rot) * dpr;
				const sin = Math.sin(pt.rot) * dpr;
				ctx.setTransform(cos, sin, -sin, cos, pt.x * dpr, pt.y * dpr);
				ctx.globalAlpha = pt.alpha * twinkle;
				ctx.drawImage(stamps.get(pt.tint)!, -size / 2, -size / 2, size, size);
			}
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};
		const next = () => {
			raf = window.requestAnimationFrame(tick);
		};
		const stop = () => {
			clearTimeout(timer);
			window.cancelAnimationFrame(raf);
		};
		// Rest while the window is in the background, and give way to scrolling.
		const start = () => {
			stop();
			if (!document.hidden) next();
		};
		const giveWay = () => {
			resumeAt = performance.now() + 180;
		};
		start();
		window.addEventListener("resize", resize);
		window.addEventListener("blur", stop);
		window.addEventListener("focus", start);
		document.addEventListener("visibilitychange", start);
		window.addEventListener("wheel", giveWay, { passive: true, capture: true });
		return () => {
			stop();
			window.removeEventListener("resize", resize);
			window.removeEventListener("blur", stop);
			window.removeEventListener("focus", start);
			document.removeEventListener("visibilitychange", start);
			window.removeEventListener("wheel", giveWay, { capture: true });
		};
	}, [runFx, holidayKind, p.holidayIntensity]);

	const preset =
		p.bgMode === "holiday"
			? (wallpapers.find((w) => w.holiday === holidayKind) ?? wallpapers[4])
			: (wallpapers.find((w) => w.id === p.bgPreset) ?? wallpapers[0]);

	const showImage =
		p.surfaceOpacity < 100 && p.bgMode === "image" && !!p.bgImage.trim();
	const showPreset =
		p.surfaceOpacity < 100 && (p.bgMode === "preset" || p.bgMode === "holiday");

	if (!showImage && !showPreset && !runFx) return null;

	return (
		<>
			{(showImage || showPreset) && (
				<div className="backdrop" aria-hidden="true">
					{showPreset && (
						<div
							className="backdropLayer"
							style={{ background: preset.background }}
						/>
					)}
					{showImage &&
						(p.bgFit === "repeat" ? (
							<div
								className="backdropLayer"
								style={{
									backgroundImage: `url("${p.bgImage.replace(/"/g, '\\"')}")`,
									backgroundRepeat: "repeat",
									backgroundPosition: "center",
								}}
							/>
						) : (
							<img
								className="backdropLayer backdropMedia"
								src={p.bgImage}
								alt=""
								style={{
									objectFit:
										p.bgFit === "contain"
											? "contain"
											: p.bgFit === "center"
												? "none"
												: "cover",
								}}
							/>
						))}
					<div className="backdropDim" />
				</div>
			)}
			{runFx && <canvas className="holidayCanvas" ref={canvasRef} />}
		</>
	);
});
