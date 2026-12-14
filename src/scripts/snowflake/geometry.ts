import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 一片雪花 = 很多块"冰刃"拼起来。每块冰刃带着自己的生长时间表（aT0 → aT1）、
// 生长起点（aRoot）和方向（aDir），着色器根据全局生长进度 uGrow 把它从根部"长"出来。
// 这样整个过程是连续的几何变形，不是缩放整片雪花，也不是切换图片或透明度。

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
	let a = seed >>> 0;
	return () => {
		a |= 0;
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

interface BladeOpts {
	length: number;
	width: number;
	thickness: number;
	/** 尖端形状：0 = 尖刺，1 = 平头六角片 */
	blunt?: number;
	/** 最宽处的位置（0..1） */
	shoulder?: number;
	segments?: number;
}

/** 沿 +X 方向的一块有倒角的冰刃，根部在原点 */
function bladeGeometry({ length: L, width: W, thickness: T, blunt = 0, shoulder = 0.3 }: BladeOpts) {
	const s = new THREE.Shape();
	const hw = W / 2;
	s.moveTo(0, 0);
	s.lineTo(L * shoulder * 0.5, hw * 0.9);
	s.lineTo(L * shoulder, hw);
	if (blunt > 0) {
		s.lineTo(L * (1 - 0.18 * blunt), hw * (0.55 + 0.35 * blunt));
		s.lineTo(L, hw * 0.25 * blunt);
		s.lineTo(L, -hw * 0.25 * blunt);
		s.lineTo(L * (1 - 0.18 * blunt), -hw * (0.55 + 0.35 * blunt));
	} else {
		s.lineTo(L * 0.82, hw * 0.55);
		s.lineTo(L, 0);
		s.lineTo(L * 0.82, -hw * 0.55);
	}
	s.lineTo(L * shoulder, -hw);
	s.lineTo(L * shoulder * 0.5, -hw * 0.9);
	s.lineTo(0, 0);
	const g = new THREE.ExtrudeGeometry(s, {
		depth: T * 0.5,
		bevelEnabled: true,
		bevelThickness: T * 0.25,
		bevelSize: Math.min(hw * 0.35, T * 0.6),
		bevelOffset: -Math.min(hw * 0.2, T * 0.3),
		bevelSegments: 2,
		curveSegments: 1,
	});
	g.translate(0, 0, -T * 0.25);
	g.deleteAttribute('uv');
	return g;
}

function hexPlate(radius: number, thickness: number, rotation = Math.PI / 6) {
	const s = new THREE.Shape();
	for (let i = 0; i < 6; i++) {
		const a = rotation + (i * Math.PI) / 3;
		const x = Math.cos(a) * radius;
		const y = Math.sin(a) * radius;
		i ? s.lineTo(x, y) : s.moveTo(x, y);
	}
	s.closePath();
	const g = new THREE.ExtrudeGeometry(s, {
		depth: thickness * 0.5,
		bevelEnabled: true,
		bevelThickness: thickness * 0.3,
		bevelSize: radius * 0.12,
		bevelOffset: -radius * 0.08,
		bevelSegments: 2,
	});
	g.translate(0, 0, -thickness * 0.25);
	g.deleteAttribute('uv');
	return g;
}

interface Piece {
	geo: THREE.BufferGeometry;
	root: THREE.Vector3;
	dir: THREE.Vector3;
	t0: number;
	t1: number;
	/** 生长前的最小尺寸（晶核用） */
	min: number;
	/** 0 = 透明冰，1 = 霜面（更粗糙） */
	frost: number;
}

function place(geo: THREE.BufferGeometry, root: THREE.Vector3, angle: number, z = 0, tilt = 0) {
	const m = new THREE.Matrix4()
		.makeTranslation(root.x, root.y, root.z + z)
		.multiply(new THREE.Matrix4().makeRotationZ(angle))
		.multiply(new THREE.Matrix4().makeRotationX(tilt));
	geo.applyMatrix4(m);
	return geo;
}

function withAttributes(p: Piece) {
	const n = p.geo.getAttribute('position').count;
	const root = new Float32Array(n * 3);
	const dir = new Float32Array(n * 3);
	const sched = new Float32Array(n * 4);
	for (let i = 0; i < n; i++) {
		root.set([p.root.x, p.root.y, p.root.z], i * 3);
		dir.set([p.dir.x, p.dir.y, p.dir.z], i * 3);
		sched.set([p.t0, p.t1, p.min, p.frost], i * 4);
	}
	p.geo.setAttribute('aRoot', new THREE.BufferAttribute(root, 3));
	p.geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
	p.geo.setAttribute('aSched', new THREE.BufferAttribute(sched, 4));
	p.geo.clearGroups();
	return p.geo;
}

/**
 * 生成一片雪花。R = 主臂长度。
 * 六条主臂共享同一个"设计"（真雪花基本六重对称），但每条臂的生长时间略有不同，
 * 再加一点点长度起伏，避免过于机械。
 */
export function buildSnowflake(seed: number, R = 2.0) {
	const rnd = mulberry32(seed);
	const r = (a: number, b: number) => a + rnd() * (b - a);
	const pieces: Piece[] = [];
	const T = R * 0.045; // 冰片厚度

	// ---- 晶核：两层六角片 ----
	const coreR = R * r(0.13, 0.17);
	pieces.push({ geo: hexPlate(coreR, T * 1.3), root: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), t0: 0, t1: 0.16, min: 0.32, frost: 0.15 });
	pieces.push({ geo: hexPlate(coreR * 0.55, T * 2.0, 0), root: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), t0: 0, t1: 0.12, min: 0.4, frost: 0.55 });

	// ---- 主臂的设计 ----
	const nSide = 3 + Math.floor(rnd() * 2); // 每条臂两侧各几根侧枝
	const sideDesign = Array.from({ length: nSide }, (_, i) => {
		const pos = 0.2 + (i / nSide) * 0.62 + r(-0.03, 0.03);
		const len = R * Math.min(0.3, (1 - pos) * r(0.38, 0.6));
		const tert = len > R * 0.2 ? Math.floor(r(1, 3.5)) : 0;
		return { pos, len, width: R * r(0.034, 0.05) * (1 - pos * 0.3), blunt: rnd() < 0.3 ? r(0.4, 1) : 0, tert };
	});
	const tipPlate = rnd() < 0.55;
	const armWidth = R * r(0.06, 0.08);
	const sectorPlate = rnd() < 0.25; // 主臂根部的扇形薄板

	for (let k = 0; k < 6; k++) {
		const ang = (k * Math.PI) / 3;
		const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0);
		const lag = r(-0.035, 0.035); // 每条臂的时间差
		const armLen = R * r(0.97, 1.03);
		const a0 = 0.1 + lag;
		const a1 = 0.62 + lag + r(-0.02, 0.02);
		const root = dir.clone().multiplyScalar(coreR * 0.55);

		// 主臂 + 中脊
		pieces.push({ geo: place(bladeGeometry({ length: armLen - coreR * 0.55, width: armWidth, thickness: T }), root, ang), root, dir, t0: a0, t1: a1, min: 0, frost: 0.1 });
		pieces.push({ geo: place(bladeGeometry({ length: (armLen - coreR * 0.55) * 0.92, width: armWidth * 0.32, thickness: T * 1.9, shoulder: 0.15 }), root, ang), root, dir, t0: a0 + 0.02, t1: a1 + 0.04, min: 0, frost: 0.0 });

		if (sectorPlate) {
			for (const side of [-1, 1]) {
				const sa = ang + side * (Math.PI / 6);
				const sdir = new THREE.Vector3(Math.cos(sa), Math.sin(sa), 0);
				pieces.push({ geo: place(bladeGeometry({ length: R * 0.2, width: R * 0.08, thickness: T * 0.35, blunt: 1, shoulder: 0.5 }), root, sa), root, dir: sdir, t0: a0 + 0.1, t1: a0 + 0.3, min: 0, frost: 0.3 });
			}
		}

		// 侧枝：主臂尖端经过之后才开始长
		for (const sd of sideDesign) {
			const base = dir.clone().multiplyScalar(coreR * 0.55 + (armLen - coreR * 0.55) * sd.pos);
			const passT = a0 + (a1 - a0) * Math.pow(sd.pos, 1.15);
			for (const side of [-1, 1]) {
				const sa = ang + side * (Math.PI / 3);
				const sdir = new THREE.Vector3(Math.cos(sa), Math.sin(sa), 0);
				const st0 = passT + r(0.0, 0.04);
				const st1 = st0 + 0.16 + (sd.len / R) * 0.35 + r(-0.02, 0.03);
				pieces.push({ geo: place(bladeGeometry({ length: sd.len, width: sd.width, thickness: T * 0.85, blunt: sd.blunt }), base, sa), root: base, dir: sdir, t0: st0, t1: st1, min: 0, frost: 0.2 });
				// 三级小枝：平行于主臂向外
				for (let j = 0; j < sd.tert; j++) {
					const tp = 0.3 + j * 0.28;
					const tb = base.clone().addScaledVector(sdir, sd.len * tp);
					const tl = sd.len * r(0.22, 0.34) * (1 - tp * 0.4);
					const tt0 = st0 + (st1 - st0) * tp + r(0.01, 0.04);
					pieces.push({ geo: place(bladeGeometry({ length: tl, width: sd.width * 0.55, thickness: T * 0.7 }), tb, ang), root: tb, dir: dir.clone(), t0: tt0, t1: tt0 + 0.13 + r(0, 0.04), min: 0, frost: 0.3 });
				}
			}
		}

		// 尖端六角小片
		if (tipPlate) {
			const tb = dir.clone().multiplyScalar(armLen * 0.96);
			pieces.push({ geo: place(hexPlate(R * 0.07, T * 0.8), tb, ang), root: tb, dir, t0: a1 - 0.02, t1: a1 + 0.14, min: 0, frost: 0.45 });
		}
	}

	const merged = mergeGeometries(pieces.map(withAttributes), false)!;
	pieces.forEach((p) => p.geo.dispose());
	merged.computeBoundingSphere();
	// 生长时形状会变，包围球按最大尺寸留足
	merged.boundingSphere!.radius = R * 1.6;
	return merged;
}

/** 漂浮的小冰晶碎片：拉长的八面体 */
export function shardGeometry() {
	const g = new THREE.OctahedronGeometry(1, 0);
	g.scale(0.22, 1, 0.12);
	return g;
}
