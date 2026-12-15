import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 雕塑感的冰晶雪花。
// 不再是"细杆 + 分叉"的雪花符号，而是一件由很多块有厚度、有切面的晶体拼成的冰雕：
//   · 中心：切面晶核（像切割过的宝石）
//   · 晶核外一块六角薄板，再加两圈小六角晶片前后交叠（一圈对着主臂，一圈插在主臂之间、稍微靠后）
//   · 六根主臂：横截面是带中脊的菱形，根部厚、向尖端逐渐变细变薄，略微向镜头翘起
//   · 侧枝、主臂背后的扇形薄片、尖端小晶体、斜着长出平面的小冰针，分布在不同深度
// 每块晶体都带着自己的"生长时间表"和"折叠角度"，着色器让它们各自从晶核长出、像花瓣一样展开。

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

/** 一个截面站点：s = 沿长度的位置 0..1，w = 宽度，t = 厚度 */
interface Station {
	s: number;
	w: number;
	t: number;
}

interface LoftOpts {
	/** 中脊有多突出：0 = 扁平的六边形截面，1 = 很尖的菱形中脊 */
	ridge?: number;
	/** 两侧边缘向上翘（像花瓣的弧面），按半宽的比例 */
	cup?: number;
	/** 整片沿长度向 +Z 弯起（像花瓣尖端翘起），按长度的比例 */
	curl?: number;
}

/**
 * 沿 +X 放样的一块晶体，根部在原点、Z 朝镜头。
 * 截面是 10 个点的多边形（上下各一条中脊、两侧带窄倒角的边），用平直着色时每个面都是清楚的切面。
 */
function loft(L: number, stations: Station[], { ridge = 0.7, cup = 0, curl = 0 }: LoftOpts = {}) {
	const rings: THREE.Vector3[][] = stations.map(({ s, w, t }) => {
		const x = s * L;
		const z0 = curl * L * s * s;
		const hw = w / 2;
		const ht = t / 2;
		const lift = cup * hw;
		const sh = ht * (1 - 0.42 * ridge); // 斜切面的高度
		// 两侧的锋利边缘各切一道很窄的倒角面：细长的灯条只会在这条窄面上留下一线细高光
		const e = ht * 0.24;
		const pts: [number, number][] = [
			[hw, lift + e],
			[hw * 0.42, sh + lift * 0.45],
			[0, ht],
			[-hw * 0.42, sh + lift * 0.45],
			[-hw, lift + e],
			[-hw, lift - e],
			[-hw * 0.42, -sh + lift * 0.45],
			[0, -ht],
			[hw * 0.42, -sh + lift * 0.45],
			[hw, lift - e],
		];
		return pts.map(([y, z]) => new THREE.Vector3(x, y, z + z0));
	});
	const pos: number[] = [];
	const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
	const n = rings[0].length;
	for (let i = 0; i < rings.length - 1; i++) {
		const A = rings[i];
		const B = rings[i + 1];
		for (let j = 0; j < n; j++) {
			const k = (j + 1) % n;
			tri(A[j], B[j], B[k]);
			tri(A[j], B[k], A[k]);
		}
	}
	// 根部封口
	const r0 = rings[0];
	const c0 = r0.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / n);
	for (let j = 0; j < n; j++) tri(c0, r0[(j + 1) % n], r0[j]);
	// 尖端封口（如果最后一站不是一个点）
	const rl = rings[rings.length - 1];
	const cl = rl.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / n);
	for (let j = 0; j < n; j++) tri(cl, rl[j], rl[(j + 1) % n]);
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.computeVertexNormals();
	return g;
}

/** 一圈一圈叠起来的六棱晶体（晶核、尖端小晶体、漂浮的碎冰都用它） */
function ringStack(rings: { r: number; z: number }[], rot = Math.PI / 6, sides = 6) {
	const R = rings.map(({ r, z }) =>
		Array.from({ length: sides }, (_, i) => {
			const a = rot + (i * Math.PI * 2) / sides;
			return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
		}),
	);
	const pos: number[] = [];
	const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
	for (let i = 0; i < R.length - 1; i++) {
		for (let j = 0; j < sides; j++) {
			const k = (j + 1) % sides;
			tri(R[i][j], R[i][k], R[i + 1][k]);
			tri(R[i][j], R[i + 1][k], R[i + 1][j]);
		}
	}
	const top = R[R.length - 1];
	const bot = R[0];
	const ct = new THREE.Vector3(0, 0, rings[rings.length - 1].z);
	const cb = new THREE.Vector3(0, 0, rings[0].z);
	for (let j = 0; j < sides; j++) {
		tri(ct, top[j], top[(j + 1) % sides]);
		tri(cb, bot[(j + 1) % sides], bot[j]);
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.computeVertexNormals();
	return g;
}

/** 切面晶核：上下两个小台面 + 中间的腰 */
function gem(r: number, h: number) {
	return ringStack([
		{ r: r * 0.5, z: -h * 0.5 },
		{ r: r * 0.92, z: -h * 0.16 },
		{ r, z: 0 },
		{ r: r * 0.92, z: h * 0.16 },
		{ r: r * 0.52, z: h * 0.5 },
	]);
}

interface Piece {
	geo: THREE.BufferGeometry;
	root: THREE.Vector3;
	dir: THREE.Vector3;
	t0: number;
	t1: number;
	/** 开始生长时向镜头折起的角度（弧度），长成时展开到 0，像花瓣打开 */
	fold: number;
	/** 动画相位（每块晶体各自不同步） */
	phase: number;
	/** 0 = 清冰，1 = 霜 */
	frost: number;
	/** 长成后的"呼吸"幅度 */
	flex: number;
	/** 晶核这种从中心长大的，给一个最小尺寸 */
	min?: number;
}

/** 把沿 +X 建好的晶体放到位：先绕自身轴转 roll，再绕 Y 抬起 pitch，再转到 angle 方向，最后平移 */
function place(geo: THREE.BufferGeometry, root: THREE.Vector3, angle: number, { z = 0, roll = 0, pitch = 0 } = {}) {
	const m = new THREE.Matrix4()
		.makeTranslation(root.x, root.y, root.z + z)
		.multiply(new THREE.Matrix4().makeRotationZ(angle))
		.multiply(new THREE.Matrix4().makeRotationY(-pitch))
		.multiply(new THREE.Matrix4().makeRotationX(roll));
	geo.applyMatrix4(m);
	return geo;
}

function withAttributes(p: Piece) {
	const n = p.geo.getAttribute('position').count;
	const root = new Float32Array(n * 3);
	const dir = new Float32Array(n * 3);
	const sched = new Float32Array(n * 4);
	const misc = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) {
		root.set([p.root.x, p.root.y, p.root.z], i * 3);
		dir.set([p.dir.x, p.dir.y, p.dir.z], i * 3);
		sched.set([p.t0, p.t1, p.fold, p.phase], i * 4);
		misc.set([p.frost, p.flex, p.min ?? 0], i * 3);
	}
	p.geo.setAttribute('aRoot', new THREE.BufferAttribute(root, 3));
	p.geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
	p.geo.setAttribute('aSched', new THREE.BufferAttribute(sched, 4));
	p.geo.setAttribute('aMisc', new THREE.BufferAttribute(misc, 3));
	return p.geo;
}

/** 生成一片雪花。R = 主臂长度。 */
export function buildSnowflake(seed: number, R = 1.55) {
	const rnd = mulberry32(seed);
	const r = (a: number, b: number) => a + rnd() * (b - a);
	const pieces: Piece[] = [];
	const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

	// ---- 每片雪花的"设计"：六重对称，但比例每次略有不同 ----
	// 统一成一种语言：六角晶片 + 有锥度的晶棱，末端都是钝的六角形收口，没有尖刺
	const coreR = R * r(0.11, 0.13);
	const plateR = R * r(0.27, 0.32);
	const armW = R * r(0.08, 0.094);
	const armT = R * r(0.05, 0.062);
	const petalL = R * r(0.2, 0.24);
	const petalW = R * r(0.13, 0.155);
	const backL = R * r(0.24, 0.29);
	const backW = R * r(0.14, 0.17);
	const sideN = 3;
	const sides = Array.from({ length: sideN }, (_, i) => ({
		pos: 0.38 + i * r(0.16, 0.18),
		len: R * (0.3 - i * 0.07) * r(0.9, 1.08),
		w: R * (0.075 - i * 0.012),
		z: (i % 2 ? -1 : 1) * R * 0.016,
		roll: (i % 2 ? -1 : 1) * r(0.08, 0.2),
	}));
	const sectorPlate = rnd() < 0.7;

	/** 有锥度的六角晶片的截面：根部收窄、中段最宽、末端是钝的六角收口 */
	const hexPlate = (w: number, t: number): Station[] => [
		{ s: 0, w: w * 0.5, t: t * 0.8 },
		{ s: 0.28, w, t },
		{ s: 0.72, w: w * 0.96, t: t * 0.9 },
		{ s: 0.93, w: w * 0.56, t: t * 0.62 },
		{ s: 1, w: w * 0.22, t: t * 0.35 },
	];

	// ---- 晶核：切面宝石 + 一块六角薄板把晶核和六根主臂连成一体 ----
	pieces.push({ geo: gem(coreR, R * 0.11), root: V(), dir: V(1, 0, 0), t0: 0, t1: 0.22, fold: 0, phase: 0, frost: 0.2, flex: 0, min: 0.35 });
	pieces.push({ geo: place(gem(coreR * 0.55, R * 0.16), V(), Math.PI / 6), root: V(), dir: V(1, 0, 0), t0: 0.02, t1: 0.2, fold: 0, phase: 0, frost: 0.02, flex: 0, min: 0.3 });
	pieces.push({
		geo: ringStack(
			[
				{ r: plateR * 0.94, z: -R * 0.012 },
				{ r: plateR, z: 0 },
				{ r: plateR * 0.94, z: R * 0.012 },
				{ r: plateR * 0.45, z: R * 0.024 },
			],
			0,
		),
		root: V(),
		dir: V(1, 0, 0),
		t0: 0.04,
		t1: 0.42,
		fold: 0,
		phase: 0,
		frost: 0.35,
		flex: 0,
		min: 0.12,
	});

	for (let k = 0; k < 6; k++) {
		const ang = (k * Math.PI) / 3;
		const dir = V(Math.cos(ang), Math.sin(ang), 0);
		const mid = ang + Math.PI / 6;
		const midDir = V(Math.cos(mid), Math.sin(mid), 0);
		const lag = r(-0.035, 0.035);
		const ph = k * 1.047 + r(0, 0.5);

		// 内圈：主臂上方的小六角晶片（比上一版小很多，只是晶核向外的过渡）
		pieces.push({
			geo: place(loft(petalL, hexPlate(petalW, R * 0.028), { ridge: 0.7, cup: 0.08, curl: 0.06 }), V(), ang, { z: R * 0.03 }),
			root: V(0, 0, R * 0.03),
			dir,
			t0: 0.08 + lag,
			t1: 0.5 + lag,
			fold: 0.95,
			phase: ph,
			frost: 0.1,
			flex: 0.8,
		});

		// 外圈：插在两根主臂之间、靠后的六角晶片，更磨砂
		pieces.push({
			geo: place(loft(backL, hexPlate(backW, R * 0.022), { ridge: 0.35, cup: 0.06, curl: -0.03 }), V(), mid, { z: -R * 0.04 }),
			root: V(0, 0, -R * 0.04),
			dir: midDir,
			t0: 0.14 + lag,
			t1: 0.6 + lag,
			fold: 0.7,
			phase: ph + 0.5,
			frost: 0.32,
			flex: 0.6,
		});

		// 主臂：根部厚、向外慢慢收细，末端是钝的六角收口 + 一颗小晶体
		const armL = R * r(0.97, 1.03) - coreR * 0.4;
		const armRoot = dir.clone().multiplyScalar(coreR * 0.4);
		const a0 = 0.1 + lag;
		const a1 = 0.72 + lag;
		pieces.push({
			geo: place(
				loft(armL, [
					{ s: 0, w: armW * 0.85, t: armT * 1.05 },
					{ s: 0.16, w: armW, t: armT },
					{ s: 0.52, w: armW * 0.8, t: armT * 0.82 },
					{ s: 0.84, w: armW * 0.6, t: armT * 0.62 },
					{ s: 0.95, w: armW * 0.48, t: armT * 0.5 },
					{ s: 1, w: armW * 0.2, t: armT * 0.28 },
				], { ridge: 0.8, curl: 0.04 }),
				armRoot,
				ang,
			),
			root: armRoot,
			dir,
			t0: a0,
			t1: a1,
			fold: 0.35,
			phase: ph,
			frost: 0.04,
			flex: 0.25,
		});

		// 主臂背后的扇形薄片：让主臂有前后两层
		if (sectorPlate) {
			const sp = dir.clone().multiplyScalar(coreR * 0.5 + armL * 0.2);
			pieces.push({
				geo: place(
					loft(armL * 0.45, [
						{ s: 0, w: armW * 1.2, t: R * 0.012 },
						{ s: 0.35, w: armW * 2.1, t: R * 0.016 },
						{ s: 0.78, w: armW * 1.8, t: R * 0.012 },
						{ s: 1, w: armW * 0.7, t: R * 0.008 },
					], { ridge: 0.2, cup: 0.08 }),
					sp,
					ang,
					{ z: -R * 0.026 },
				),
				root: sp.clone().setZ(-R * 0.026),
				dir,
				t0: a0 + 0.14,
				t1: a0 + 0.5,
				fold: 0.55,
				phase: ph + 1.2,
				frost: 0.42,
				flex: 0.4,
			});
		}

		// 侧枝：从主臂上连续地长出来（主臂的生长前沿经过时才开始），是有锥度的六角晶片而不是尖刺
		for (const sd of sides) {
			const base = dir.clone().multiplyScalar(coreR * 0.4 + armL * sd.pos);
			const passT = a0 + (a1 - a0) * Math.pow(sd.pos, 1.1) - 0.02;
			for (const s of [-1, 1]) {
				const sa = ang + s * (Math.PI / 3);
				const sdir = V(Math.cos(sa), Math.sin(sa), 0);
				const st0 = passT + r(0.0, 0.04);
				const st1 = st0 + 0.26 + (sd.len / R) * 0.35;
				const len = sd.len * r(0.92, 1.08);
				pieces.push({
					geo: place(loft(len, hexPlate(sd.w, armT * 0.62), { ridge: 0.7, cup: 0.05, curl: 0.05 }), base, sa, { z: sd.z, roll: s * sd.roll }),
					root: base.clone().setZ(sd.z),
					dir: sdir,
					t0: st0,
					t1: st1,
					fold: 0.75,
					phase: ph + sd.pos * 3 + (s > 0 ? 0 : 1.6),
					frost: 0.12,
					flex: 0.7,
				});
			}
		}

		// 尖端的小六角晶体：主臂的钝头收口
		const tb = dir.clone().multiplyScalar(coreR * 0.4 + armL * 0.97);
		pieces.push({ geo: place(gem(R * 0.05, R * 0.045), tb, ang), root: tb, dir, t0: a1 - 0.06, t1: a1 + 0.18, fold: 0, phase: ph, frost: 0.3, flex: 0 });

		// 一颗斜着长出平面的小晶体：不同深度的细节（短、钝）
		{
			const at = r(0.3, 0.62);
			const base = dir.clone().multiplyScalar(coreR * 0.4 + armL * at);
			const na = ang + (rnd() < 0.5 ? 1 : -1) * r(0.4, 0.7);
			const nl = R * r(0.06, 0.085);
			pieces.push({
				geo: place(
					loft(nl, [
						{ s: 0, w: R * 0.024, t: R * 0.02 },
						{ s: 0.5, w: R * 0.028, t: R * 0.022 },
						{ s: 1, w: R * 0.012, t: R * 0.01 },
					], { ridge: 0.8 }),
					base,
					na,
					{ pitch: r(0.45, 0.8) },
				),
				root: base,
				dir: V(Math.cos(na), Math.sin(na), 0),
				t0: a0 + (a1 - a0) * at + 0.06,
				t1: a0 + (a1 - a0) * at + 0.32,
				fold: 0.5,
				phase: ph + 2.1,
				frost: 0.08,
				flex: 1,
			});
		}
	}

	const merged = mergeGeometries(pieces.map(withAttributes), false)!;
	pieces.forEach((p) => p.geo.dispose());
	merged.computeBoundingSphere();
	merged.boundingSphere!.radius = R * 1.7;
	return merged;
}

/** 漂浮的小冰晶：两头尖的六棱柱 */
export function shardGeometry() {
	return ringStack([
		{ r: 0.0, z: -1 },
		{ r: 0.32, z: -0.62 },
		{ r: 0.34, z: 0.45 },
		{ r: 0.0, z: 1 },
	]);
}
