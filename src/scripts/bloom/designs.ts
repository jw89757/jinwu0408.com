import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROFILES, placeSheet, sheetGeometry, sheetPoint, type SheetOpts } from './sheet';

// 三个 Frozen Bloom 雕塑方案。都保留六重对称，但造型语言完全不同：
//   A 层叠绽放：每个区域是三片前后交叠、弧度不同的薄冰片，外加细小的冰羽；中心是一团层叠的小冰片花苞
//   B 冰晶莲：四层由外到内、越来越立起来的宽阔冰瓣，像一朵从上往下看的冰莲；中心是竖起的薄片簇
//   C 冰羽星：六条细长的冰羽，每条由一片弯曲的主片和许多斜向的细羽片组成，后面衬着六片淡淡的大薄片

export type DesignId = 'A' | 'B' | 'C';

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

export function buildDesign(id: DesignId) {
	return id === 'A' ? designA() : id === 'B' ? designB() : designC();
}
