import * as THREE from 'three';

// Frozen Bloom 的冰：半透明冰 + 磨砂玻璃 + 很淡的珍珠光。
// 用"叠透"而不是不透明的折射：每片冰本身很薄、大部分是透的，
// 正对镜头的地方几乎看穿，侧面（菲涅尔）和较厚的中心更实、更白，
// 多片叠在一起时自然更亮更实，就像参考视频里层层叠叠的花瓣。
// 冰片里的细晶脉是一张贴图（沿每片冰的 uv 画出的树枝状脉纹）。

/** 画一张冰晶脉纹贴图：中脊 + 斜向分出的细脉 + 更细的二级脉 + 细碎的霜点 */
function veinTexture(size = 1024) {
	const c = document.createElement('canvas');
	c.width = size;
	c.height = size / 2;
	const g = c.getContext('2d')!;
	g.fillStyle = '#000';
	g.fillRect(0, 0, c.width, c.height);
	const H = c.height;
	const W = c.width;
	let seed = 7;
	const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
	g.lineCap = 'round';
	const line = (x0: number, y0: number, x1: number, y1: number, w: number, a: number) => {
		g.strokeStyle = `rgba(255,255,255,${a})`;
		g.lineWidth = w;
		g.beginPath();
		g.moveTo(x0, y0);
		g.lineTo(x1, y1);
		g.stroke();
	};
	g.filter = 'blur(1.2px)';
	// 中脊（u 方向 = x，v = 0.5 在 y 的中线）
	line(0, H / 2, W * 0.97, H / 2, 5, 0.9);
	// 主脉：从中脊斜着分出，平行排列（像雪花和羽毛）
	for (let i = 0; i < 26; i++) {
		const x = W * (0.03 + i * 0.037);
		const len = H * (0.5 - 0.14 * (i / 26)) * (0.85 + rnd() * 0.3);
		for (const s of [-1, 1]) {
			const ang = 0.62 + (rnd() - 0.5) * 0.12;
			const x1 = x + Math.cos(ang) * len;
			const y1 = H / 2 + s * Math.sin(ang) * len;
			line(x, H / 2, x1, y1, 2.4, 0.55);
			// 二级细脉
			for (let k = 1; k <= 3; k++) {
				const t = k / 4;
				const bx = x + (x1 - x) * t;
				const by = H / 2 + (y1 - H / 2) * t;
				const l2 = len * 0.22 * (1 - t * 0.5);
				line(bx, by, bx + Math.cos(ang + 0.7) * l2, by + s * Math.sin(ang + 0.7) * l2 * 0.2 + s * l2 * 0.25, 1.1, 0.35);
			}
		}
	}
	g.filter = 'none';
	// 细碎的霜点
	const img = g.getImageData(0, 0, W, H);
	const d = img.data;
	for (let i = 0; i < d.length; i += 4) {
		if (Math.random() < 0.012) {
			const v = 60 + Math.random() * 120;
			d[i] = Math.max(d[i], v);
			d[i + 1] = Math.max(d[i + 1], v);
			d[i + 2] = Math.max(d[i + 2], v);
		}
	}
	g.putImageData(img, 0, 0);
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.NoColorSpace;
	tex.anisotropy = 8;
	tex.generateMipmaps = true;
	return tex;
}

/** look：'ice' = 之前三个方案的银蓝冰；'pearl' = 参考图里的珍珠淡紫白，边缘带一点粉白的柔光 */
export function createBloomMaterial({ look = 'ice' as 'ice' | 'pearl' } = {}) {
	const pearl = look === 'pearl';
	const uniforms = {
		tVein: { value: veinTexture() },
		uTime: { value: 0 },
		uRim: { value: pearl ? new THREE.Color('#ffd9ef') : new THREE.Color('#c8d4ff') },
		uRimK: { value: pearl ? 0.55 : 0 },
		uAlphaK: { value: pearl ? 1.35 : 1 },
		uAlphaBase: { value: pearl ? 0.32 : 0 },
	};
	const mat = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color(pearl ? '#ddd2f0' : '#d4e0f8'),
		metalness: 0,
		roughness: 0.18,
		transparent: true,
		opacity: 1,
		depthWrite: false,
		side: THREE.FrontSide, // 每片冰本身是封闭的薄壳：正反两面各算一层
		specularIntensity: 1,
		envMapIntensity: 1.2,
		iridescence: pearl ? 0.55 : 0.35,
		iridescenceIOR: 1.3,
		iridescenceThicknessRange: [260, 520],
		sheen: pearl ? 0.6 : 0.35,
		sheenColor: new THREE.Color(pearl ? '#f2dcff' : '#bfcfff'),
		sheenRoughness: 0.5,
		clearcoat: 0.6,
		clearcoatRoughness: 0.08,
	});
	mat.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute float aThick;\nattribute float aFrost;\nvarying float vThick;\nvarying float vFrost;\nvarying vec2 vSheetUv;\nvarying vec3 vObj;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvThick = aThick;\nvFrost = aFrost;\nvSheetUv = uv;\nvObj = position;');
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				uniform sampler2D tVein;
				uniform vec3 uRim;
				uniform float uRimK;
				uniform float uAlphaK;
				uniform float uAlphaBase;
				varying float vThick;
				varying float vFrost;
				varying vec2 vSheetUv;
				varying vec3 vObj;
				float bHash(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
				float bNoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
					return mix(mix(mix(bHash(i),bHash(i+vec3(1,0,0)),f.x),mix(bHash(i+vec3(0,1,0)),bHash(i+vec3(1,1,0)),f.x),f.y),
					           mix(mix(bHash(i+vec3(0,0,1)),bHash(i+vec3(1,0,1)),f.x),mix(bHash(i+vec3(0,1,1)),bHash(i+vec3(1,1,1)),f.x),f.y),f.z); }
				float gVein; float gFrostAmt;`,
			)
			.replace(
				'#include <roughnessmap_fragment>',
				`#include <roughnessmap_fragment>
				gVein = texture2D(tVein, vSheetUv).r;
				// 磨砂：边缘和每片自己的霜量，加一点点低频起伏
				float edge = 1.0 - smoothstep(0.0, 0.5, vThick);
				gFrostAmt = clamp(vFrost * 0.7 + edge * 0.35 + (bNoise(vObj * 6.0) - 0.5) * 0.3, 0.0, 1.0);
				roughnessFactor = clamp(mix(0.06, 0.42, gFrostAmt) - gVein * 0.04, 0.03, 1.0);`,
			)
			.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>
				{
					// 晶脉做一点凹凸：用贴图的梯度扰动法线
					vec2 e = vec2(1.0 / 1024.0, 1.0 / 512.0);
					float vx = texture2D(tVein, vSheetUv + vec2(e.x, 0.0)).r - texture2D(tVein, vSheetUv - vec2(e.x, 0.0)).r;
					float vy = texture2D(tVein, vSheetUv + vec2(0.0, e.y)).r - texture2D(tVein, vSheetUv - vec2(0.0, e.y)).r;
					normal = normalize(normal + vec3(vx, vy, 0.0) * 0.35);
				}`,
			)
			.replace(
				'#include <emissivemap_fragment>',
				`#include <emissivemap_fragment>
				// 光在较厚的磨砂冰里散开：很淡的银蓝色，晶脉稍亮
				totalEmissiveRadiance += vec3(0.62, 0.68, 0.82) * (0.025 * gFrostAmt * vThick + gVein * 0.035);
				// 薄边发一点粉白的柔光（像参考图里瓣缘被光勾出来）
				totalEmissiveRadiance += uRim * uRimK * pow(1.0 - smoothstep(0.0, 0.35, vThick), 2.0) * (0.35 + 0.65 * smoothstep(0.2, 0.9, vSheetUv.x));`,
			)
			.replace(
				'#include <opaque_fragment>',
				`{
					// 叠透：正对镜头几乎是透明的，侧面（菲涅尔）、厚的地方、磨砂和晶脉处更实
					vec3 vd = normalize(vViewPosition);
					float fres = pow(1.0 - abs(dot(normal, vd)), 2.2);
					float a = 0.035 + 0.08 * vThick + 0.1 * gFrostAmt + 0.42 * fres + 0.2 * gVein;
					diffuseColor.a = clamp(uAlphaBase * (0.4 + 0.6 * vThick) + a * uAlphaK, 0.0, 0.92);
				}
				#include <opaque_fragment>`,
			);
	};
	mat.customProgramCacheKey = () => 'frozen-bloom-v2';
	return { material: mat, uniforms };
}
