import * as THREE from 'three';

// Frozen Bloom 的基本单元：一片薄薄的、带弧度的冰片。
// 参数化曲面：u 沿长度（0 根部 → 1 尖端），v 横跨宽度（-1 → 1）。
// 中间厚、边缘薄到 0（像真的薄冰/花瓣），可以沿长度弯起、横向成碗状、扭转、边缘轻微起伏。

export interface SheetOpts {
	length: number;
	width: number;
	/** 中心最厚处的厚度 */
	thickness?: number;
	/** 宽度轮廓：[u, 相对宽度] 关键点，中间平滑插值 */
	profile?: [number, number][];
	/** 沿长度向 +Z 弯起的总角度（弧度） */
	bend?: number;
	/** 横向的碗状弧度（边缘抬起，按宽度比例） */
	cup?: number;
	/** 沿长度的扭转（弧度） */
	twist?: number;
	/** 边缘的轻微起伏 */
	ruffle?: number;
	ruffleFreq?: number;
	/** 锯齿边：齿深（相对宽度）和沿长度的齿数，齿尖朝向尖端，像蕨叶的小裂片 */
	serrate?: number;
	serrateFreq?: number;
	/** 网格密度 */
	nu?: number;
	nv?: number;
}

export const PROFILES = {
	/** 尖叶形，尖端略钝 */
	leaf: [[0, 0.08], [0.15, 0.62], [0.42, 1], [0.72, 0.78], [0.92, 0.3], [1, 0]] as [number, number][],
	/** 六角形钝头：两侧平行，尖端是钝角 */
	hex: [[0, 0.1], [0.12, 0.75], [0.3, 1], [0.7, 1], [0.88, 0.62], [1, 0]] as [number, number][],
	/** 细长的羽片 */
	frond: [[0, 0.3], [0.1, 0.9], [0.5, 1], [0.85, 0.6], [1, 0]] as [number, number][],
	/** 尖头莲瓣：中段最宽，收成一个尖 */
	pointed: [[0, 0.1], [0.18, 0.6], [0.46, 1], [0.7, 0.84], [0.88, 0.42], [1, 0]] as [number, number][],
	/** 宽阔的莲瓣 */
	lotus: [[0, 0.12], [0.2, 0.7], [0.5, 1], [0.78, 0.88], [0.94, 0.45], [1, 0]] as [number, number][],
};

function sampleProfile(p: [number, number][], u: number) {
	for (let i = 0; i < p.length - 1; i++) {
		const [u0, w0] = p[i];
		const [u1, w1] = p[i + 1];
		if (u <= u1) {
			const t = (u - u0) / Math.max(u1 - u0, 1e-6);
			const s = t * t * (3 - 2 * t);
			return w0 + (w1 - w0) * s;
		}
	}
	return p[p.length - 1][1];
}

export function sheetGeometry({
	length: L,
	width: W,
	thickness: T = 0.03,
	profile = PROFILES.leaf,
	bend = 0,
	cup = 0,
	twist = 0,
	ruffle = 0,
	ruffleFreq = 5,
	serrate = 0,
	serrateFreq = 6,
	nu = 34,
	nv = 12,
}: SheetOpts) {
	// 中线：在 XZ 平面里沿长度弯起
	const cx: number[] = [];
	const cz: number[] = [];
	const ca: number[] = [];
	let x = 0, z = 0;
	for (let i = 0; i <= nu; i++) {
		const u = i / nu;
		const a = bend * u * u; // 越往尖端弯得越多
		cx.push(x);
		cz.push(z);
		ca.push(a);
		const ds = L / nu;
		x += Math.cos(a) * ds;
		z += Math.sin(a) * ds;
	}

	const pos: number[] = [];
	const uv: number[] = [];
	const thick: number[] = [];
	const idx: number[] = [];
	const stride = nv * 2 + 1;
	for (const side of [1, -1]) {
		const base = pos.length / 3;
		for (let i = 0; i <= nu; i++) {
			const u = i / nu;
			let hw = (W / 2) * sampleProfile(profile, u);
			if (serrate > 0) {
				const f = (u * serrateFreq) % 1; // 锯齿：每个齿从根部的凹口长到尖端的齿尖
				hw *= 1 - serrate * (1 - f) * Math.min(1, u * 4);
			}
			const tw = twist * u;
			const nx = -Math.sin(ca[i]);
			const nz = Math.cos(ca[i]);
			for (let j = 0; j <= nv * 2; j++) {
				const v = j / nv - 1; // -1..1
				const y = v * hw;
				// 厚度：中间厚、边缘为 0；越往尖端越薄
				const t = T * Math.pow(Math.max(0, 1 - v * v), 0.65) * (1 - 0.65 * Math.pow(u, 1.3)) * Math.min(1, u * 12 + 0.25);
				const lift = cup * hw * v * v + ruffle * hw * Math.pow(Math.abs(v), 3) * Math.sin(u * ruffleFreq * Math.PI + v * 2.0);
				const off = lift + (side * t) / 2;
				// 扭转：截面绕中线转
				const yy = y * Math.cos(tw) - off * Math.sin(tw);
				const oo = y * Math.sin(tw) + off * Math.cos(tw);
				pos.push(cx[i] + nx * oo, yy, cz[i] + nz * oo);
				uv.push(u, v * 0.5 + 0.5);
				thick.push(t / T);
			}
		}
		for (let i = 0; i < nu; i++) {
			for (let j = 0; j < nv * 2; j++) {
				const a = base + i * stride + j;
				const b = a + stride;
				if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
				else idx.push(a, a + 1, b, b, a + 1, b + 1);
			}
		}
	}
	const g = new THREE.BufferGeometry();
	g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
	g.setAttribute('aThick', new THREE.Float32BufferAttribute(thick, 1));
	g.setIndex(idx);
	g.computeVertexNormals();
	return g;
}

/** 放到位：先绕自身 X 轴横滚 roll，再抬起 pitch（尖端朝 +Z），再转到平面里的 angle，最后平移 */
export function placeSheet(geo: THREE.BufferGeometry, { angle = 0, pitch = 0, roll = 0, at = new THREE.Vector3() }: { angle?: number; pitch?: number; roll?: number; at?: THREE.Vector3 }) {
	const m = new THREE.Matrix4()
		.makeTranslation(at.x, at.y, at.z)
		.multiply(new THREE.Matrix4().makeRotationZ(angle))
		.multiply(new THREE.Matrix4().makeRotationY(-pitch))
		.multiply(new THREE.Matrix4().makeRotationX(roll));
	geo.applyMatrix4(m);
	return geo;
}

/** 一片冰中线上某处（u）放好位置之后的坐标：用来把小晶片准确地"长"在大片上 */
export function sheetPoint(opts: SheetOpts, u: number, place: { angle?: number; pitch?: number; roll?: number; at?: THREE.Vector3 }) {
	const nu = 200;
	const bend = opts.bend ?? 0;
	let x = 0, z = 0;
	const steps = Math.round(u * nu);
	for (let i = 0; i < steps; i++) {
		const a = bend * (i / nu) ** 2;
		x += (Math.cos(a) * opts.length) / nu;
		z += (Math.sin(a) * opts.length) / nu;
	}
	const at = place.at ?? new THREE.Vector3();
	const m = new THREE.Matrix4()
		.makeTranslation(at.x, at.y, at.z)
		.multiply(new THREE.Matrix4().makeRotationZ(place.angle ?? 0))
		.multiply(new THREE.Matrix4().makeRotationY(-(place.pitch ?? 0)))
		.multiply(new THREE.Matrix4().makeRotationX(place.roll ?? 0));
	return new THREE.Vector3(x, 0, z).applyMatrix4(m);
}
