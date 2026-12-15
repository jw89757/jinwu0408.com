import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROFILES, placeSheet, sheetGeometry, sheetPoint, type SheetOpts } from './sheet';

// 三个 Frozen Bloom 雕塑方案。都保留六重对称，但造型语言完全不同：
//   A 层叠绽放：每个区域是三片前后交叠、弧度不同的薄冰片，外加细小的冰羽；中心是一团层叠的小冰片花苞
//   B 冰晶莲：四层由外到内、越来越立起来的宽阔冰瓣，像一朵从上往下看的冰莲；中心是竖起的薄片簇
//   C 冰羽星：六条细长的冰羽，每条由一片弯曲的主片和许多斜向的细羽片组成，后面衬着六片淡淡的大薄片

//   D 冰莲蕨羽（Jin 选的参考图）：四层尖头莲瓣 + 十二条蕨叶状冰羽（六长六短）+ 中心一颗多面水晶泪滴

export type DesignId = 'A' | 'B' | 'C' | 'D';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const dirAt = (a: number, r: number, z = 0) => V(Math.cos(a) * r, Math.sin(a) * r, z);

interface Part {
	opts: SheetOpts;
	angle: number;
	pitch?: number;
	roll?: number;
	at?: THREE.Vector3;
	/** 0 = 清冰，1 = 磨砂（传给材质） */
	frost?: number;
}

function build(parts: Part[]) {
	const geos = parts.map((p) => {
		const g = placeSheet(sheetGeometry(p.opts), { angle: p.angle, pitch: p.pitch, roll: p.roll, at: p.at });
		const n = g.getAttribute('position').count;
		g.setAttribute('aFrost', new THREE.Float32BufferAttribute(new Array(n).fill(p.frost ?? 0.3), 1));
		return g;
	});
	const merged = mergeGeometries(geos, false)!;
	geos.forEach((g) => g.dispose());
	merged.computeBoundingSphere();
	return merged;
}

function designA() {
	const parts: Part[] = [];
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3;
		const j = k % 2 ? 1 : -1; // 相邻区域交替，让六个区域不完全一样
		// 主片：长、柔和的弧度，尖端微微向镜头卷起
		const main: Part = { opts: { length: 1.5, width: 0.46, thickness: 0.05, profile: PROFILES.hex, bend: 0.38, cup: 0.22, twist: 0.08 * j, ruffle: 0.03 }, angle: a, pitch: 0.1, at: dirAt(a, 0.12, 0.02), frost: 0.25 };
		parts.push(main);
		// 两侧的副片：更短、更靠后、扭向两边
		for (const s of [-1, 1]) {
			parts.push({ opts: { length: 1.12, width: 0.34, thickness: 0.035, profile: PROFILES.leaf, bend: 0.5, cup: 0.18, twist: 0.35 * s, ruffle: 0.05 }, angle: a + s * 0.2, pitch: 0.2, roll: s * 0.25, at: dirAt(a + s * 0.2, 0.18, -0.06), frost: 0.45 });
		}
		// 区域之间更立起来的短片：前后遮挡
		parts.push({ opts: { length: 0.72, width: 0.3, thickness: 0.04, profile: PROFILES.leaf, bend: 0.6, cup: 0.3, twist: 0.1 * j }, angle: a + Math.PI / 6, pitch: 0.55, at: dirAt(a + Math.PI / 6, 0.1, 0.04), frost: 0.2 });
		// 冰羽：沿主片两侧斜着伸出的细薄片，完成雪花的轮廓
		for (const [u, len] of [[0.5, 0.5], [0.72, 0.36], [0.9, 0.22]] as const) {
			for (const s of [-1, 1]) {
				parts.push({ opts: { length: len, width: 0.07, thickness: 0.018, profile: PROFILES.frond, bend: 0.3, cup: 0.1, twist: 0.25 * s }, angle: a + s * 0.85, pitch: 0.2 + u * 0.25, at: sheetPoint(main.opts, u * 0.97, main).add(V(0, 0, 0.012)), frost: 0.15 });
			}
		}
	}
	// 中心花苞：两圈小冰片，一圈半立、一圈更立
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3 + Math.PI / 6;
		parts.push({ opts: { length: 0.42, width: 0.26, thickness: 0.035, profile: PROFILES.lotus, bend: 0.7, cup: 0.35 }, angle: a, pitch: 0.75, at: dirAt(a, 0.04, 0.03), frost: 0.35 });
		parts.push({ opts: { length: 0.26, width: 0.17, thickness: 0.03, profile: PROFILES.lotus, bend: 0.8, cup: 0.4 }, angle: a + Math.PI / 6, pitch: 1.15, at: dirAt(a, 0.02, 0.06), frost: 0.2 });
	}
	return build(parts);
}

function designB() {
	const parts: Part[] = [];
	const tiers = [
		{ L: 1.55, W: 0.78, pitch: 0.08, bend: 0.3, cup: 0.26, off: 0, z: -0.08, frost: 0.5, r: 0.1 },
		{ L: 1.2, W: 0.62, pitch: 0.36, bend: 0.4, cup: 0.3, off: Math.PI / 6, z: -0.02, frost: 0.35, r: 0.08 },
		{ L: 0.82, W: 0.46, pitch: 0.72, bend: 0.5, cup: 0.34, off: 0, z: 0.03, frost: 0.25, r: 0.06 },
		{ L: 0.46, W: 0.28, pitch: 1.12, bend: 0.6, cup: 0.4, off: Math.PI / 6, z: 0.06, frost: 0.15, r: 0.03 },
	];
	tiers.forEach((t, ti) => {
		for (let k = 0; k < 6; k++) {
			const a = (k * Math.PI) / 3 + t.off;
			const j = (k + ti) % 2 ? 1 : -1;
			parts.push({ opts: { length: t.L, width: t.W, thickness: 0.04, profile: PROFILES.hex, bend: t.bend, cup: t.cup, twist: 0.06 * j, ruffle: 0.025 }, angle: a, pitch: t.pitch, at: dirAt(a, t.r, t.z), frost: t.frost });
		}
	});
	// 外圈瓣上长出的细小冰晶：让轮廓带一点雪花的感觉（准确地贴在瓣面上）
	const t0 = tiers[0];
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3;
		const outer = { opts: { length: t0.L, width: t0.W, profile: PROFILES.hex, bend: t0.bend }, angle: a, pitch: t0.pitch, at: dirAt(a, t0.r, t0.z) };
		for (const s of [-1, 1]) {
			parts.push({ opts: { length: 0.3, width: 0.08, thickness: 0.02, profile: PROFILES.frond, bend: 0.25, cup: 0.1 }, angle: a + s * 0.9, pitch: 0.3, at: sheetPoint(outer.opts, 0.78, outer).add(V(0, 0, 0.03)), frost: 0.2 });
		}
		parts.push({ opts: { length: 0.34, width: 0.07, thickness: 0.02, profile: PROFILES.frond, bend: 0.2 }, angle: a, pitch: 0.42, at: sheetPoint(outer.opts, 0.97, outer), frost: 0.2 });
	}
	// 中心：竖起的细薄片簇，围着一颗小小的、杯状的晶核
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3 + Math.PI / 6;
		parts.push({ opts: { length: 0.14, width: 0.12, thickness: 0.03, profile: PROFILES.lotus, bend: 0.9, cup: 0.4 }, angle: a, pitch: 0.4, at: V(0, 0, 0.05), frost: 0.5 });
	}
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3;
		parts.push({ opts: { length: 0.22, width: 0.09, thickness: 0.02, profile: PROFILES.frond, bend: 0.4, cup: 0.2 }, angle: a, pitch: 1.35, at: dirAt(a, 0.015, 0.08), frost: 0.1 });
	}
	return build(parts);
}

function designC() {
	const parts: Part[] = [];
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3;
		const j = k % 2 ? 1 : -1;
		// 主羽片：细长、带扭转
		parts.push({ opts: { length: 1.7, width: 0.17, thickness: 0.04, profile: PROFILES.frond, bend: 0.28, cup: 0.25, twist: 0.4 * j }, angle: a, pitch: 0.12, at: dirAt(a, 0.08, 0.02), frost: 0.15 });
		// 细羽：沿主片两侧斜伸，越往外越短，交替前后
		for (let i = 0; i < 7; i++) {
			const u = 0.2 + i * 0.105;
			const len = 0.5 * (1 - u * 0.78);
			for (const s of [-1, 1]) {
				const along = 0.08 + 1.7 * u;
				parts.push({ opts: { length: len, width: 0.1, thickness: 0.018, profile: PROFILES.leaf, bend: 0.35, cup: 0.15, twist: 0.3 * s }, angle: a + s * 0.95, pitch: 0.18 + (i % 2) * 0.12, roll: s * 0.2, at: dirAt(a, along, 0.02 + 0.28 * u * u + (i % 2 ? 0.015 : -0.015)), frost: 0.2 });
			}
		}
		// 后面衬着的大薄片：很淡、很磨砂
		parts.push({ opts: { length: 0.78, width: 0.5, thickness: 0.025, profile: PROFILES.lotus, bend: 0.25, cup: 0.2, ruffle: 0.06 }, angle: a + Math.PI / 6, pitch: 0.15, at: dirAt(a + Math.PI / 6, 0.05, -0.1), frost: 0.7 });
	}
	// 中心：两层错开的六角星小片
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3;
		parts.push({ opts: { length: 0.3, width: 0.16, thickness: 0.035, profile: PROFILES.hex, bend: 0.5, cup: 0.3 }, angle: a + Math.PI / 6, pitch: 0.6, at: dirAt(a, 0.02, 0.04), frost: 0.3 });
		parts.push({ opts: { length: 0.2, width: 0.1, thickness: 0.03, profile: PROFILES.hex, bend: 0.6, cup: 0.3 }, angle: a, pitch: 1.0, at: dirAt(a, 0.01, 0.07), frost: 0.1 });
	}
	return build(parts);
}

/** 一条蕨叶状冰羽：细细的主轴 + 两侧一对对带锯齿的小羽片，越往尖端越短，羽片斜着指向尖端 */
function fern(parts: Part[], a: number, o: { L: number; r: number; z: number; pitch: number; pinna: number; pairs: number; frost: number; seed: number }) {
	const rachis: Part = { opts: { length: o.L, width: 0.07, thickness: 0.03, profile: PROFILES.frond, bend: 0.16, cup: 0.1, nu: 30, nv: 3 }, angle: a, pitch: o.pitch, at: dirAt(a, o.r, o.z), frost: o.frost };
	parts.push(rachis);
	let s = o.seed;
	const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
	for (let i = 0; i < o.pairs; i++) {
		const u = 0.06 + (0.92 * i) / (o.pairs - 1);
		// 羽片长度：根部略短，中段最长，往尖端逐渐收
		const len = o.pinna * Math.pow(1 - u * 0.93, 0.85) * (0.62 + 0.38 * Math.min(1, u / 0.22));
		for (const side of [-1, 1]) {
			const at = sheetPoint(rachis.opts, u, rachis).add(V(0, 0, side * 0.004 + (i % 2 ? 0.006 : -0.006)));
			parts.push({
				opts: { length: len, width: len * 0.36, thickness: 0.016, profile: PROFILES.leaf, bend: 0.35 + rnd() * 0.2, cup: 0.18, twist: side * (0.25 + rnd() * 0.2), serrate: 0.55, serrateFreq: 4.5, nu: 22, nv: 3 },
				angle: a + side * (0.82 + (rnd() - 0.5) * 0.12),
				pitch: o.pitch + 0.03 + rnd() * 0.06,
				roll: side * 0.15,
				at,
				frost: o.frost,
			});
		}
	}
}

function designD() {
	const { petals, fronds } = designDParts();
	return build([...fronds, ...petals]);
}

/** D 的冰羽和莲瓣分开给：首页上莲瓣要先写深度，挡住它背后的冰羽 */
export function buildLotus() {
	const { petals, fronds } = designDParts();
	return { petals: build(petals), fronds: build(fronds) };
}

function designDParts() {
	const parts: Part[] = [];
	// 冰羽在花瓣后面：六条长的从花瓣之间伸出去，六条短的藏在外层花瓣背后、从瓣尖两侧露出来
	for (let k = 0; k < 6; k++) {
		const a = (k * Math.PI) / 3 + Math.PI / 6;
		fern(parts, a, { L: 1.95, r: 0.55, z: -0.16, pitch: 0.06, pinna: 0.5, pairs: 19, frost: 0.55, seed: 101 + k * 13 });
		fern(parts, a - Math.PI / 6, { L: 1.3, r: 0.6, z: -0.24, pitch: 0.04, pinna: 0.38, pairs: 13, frost: 0.6, seed: 307 + k * 17 });
	}
	// 莲瓣：四层，由外到内越来越立、越来越小，相邻层错开 30°；瓣尖微微向前卷
	const fronds = parts.splice(0);
	const tiers = [
		{ L: 1.55, W: 0.86, pitch: 0.16, bend: 0.5, cup: 0.32, off: 0, z: -0.06, frost: 0.4, r: 0.08 },
		{ L: 1.28, W: 0.74, pitch: 0.46, bend: 0.55, cup: 0.34, off: Math.PI / 6, z: -0.02, frost: 0.32, r: 0.07 },
		{ L: 0.96, W: 0.56, pitch: 0.86, bend: 0.6, cup: 0.36, off: 0, z: 0.02, frost: 0.3, r: 0.05 },
		{ L: 0.7, W: 0.4, pitch: 1.18, bend: 0.65, cup: 0.4, off: Math.PI / 6, z: 0.05, frost: 0.25, r: 0.04 },
	];
	tiers.forEach((t, ti) => {
		for (let k = 0; k < 6; k++) {
			const a = (k * Math.PI) / 3 + t.off;
			const j = (k + ti) % 2 ? 1 : -1;
			parts.push({ opts: { length: t.L, width: t.W, thickness: 0.045, profile: PROFILES.pointed, bend: t.bend, cup: t.cup, twist: 0.07 * j, ruffle: 0.02, nu: 36, nv: 12 }, angle: a, pitch: t.pitch, at: dirAt(a, t.r, t.z), frost: t.frost });
		}
	});
	return { petals: parts, fronds };
}

/** 中心的水晶泪滴：八个面的车削体，尖头朝前（+Z），用平面着色显出切面 */
export function buildCrystal() {
	const pts = [
		[0, 0], [0.11, 0.04], [0.175, 0.15], [0.18, 0.26], [0.145, 0.4], [0.08, 0.55], [0, 0.72],
	].map(([r, h]) => new THREE.Vector2(r, h));
	const g = new THREE.LatheGeometry(pts, 8).toNonIndexed();
	// 车削轴是 +Y：先放倒到 +Z，再往 +Y 回扶一点，这样微微后仰看过去时泪滴是"立着"的
	g.rotateX(Math.PI / 2 - 0.6);
	g.translate(0, 0, 0.04);
	g.computeVertexNormals();
	const n = g.getAttribute('position').count;
	g.setAttribute('aThick', new THREE.Float32BufferAttribute(new Array(n).fill(1), 1));
	g.setAttribute('aFrost', new THREE.Float32BufferAttribute(new Array(n).fill(0.05), 1));
	g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0.995), 2));
	return g;
}

export function buildDesign(id: DesignId) {
	return id === 'A' ? designA() : id === 'B' ? designB() : id === 'C' ? designC() : designD();
}
