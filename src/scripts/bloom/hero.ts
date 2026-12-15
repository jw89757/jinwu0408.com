import * as THREE from 'three';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildCrystal, buildLotus } from './designs';
import { createBloomMaterial } from './material';
import { PROFILES, placeSheet, sheetGeometry } from './sheet';
import { background, studio } from './stage';

// 首页第一屏的冰莲（静态版，还没有动画）。
// 构图：桌面上冰莲在右边、文字在左边；手机上冰莲在上、文字在下。
// 位置由页面上文字块的实际位置算出来，保证冰莲不会压到文字。

/** 冰莲（含冰羽）在自身坐标里的大致半径 */
const R_WORLD = 2.5;
const FOV = 30;

export interface HeroOpts {
	canvas: HTMLCanvasElement;
	/** 文字块：冰莲要避开它 */
	text: HTMLElement;
	header?: HTMLElement | null;
	mobile: boolean;
	onFirstFrame?: () => void;
}

export function startBloomHero({ canvas, text, header, mobile, onFirstFrame }: HeroOpts) {
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;

	const scene = new THREE.Scene();
	scene.background = background(true);
	scene.environment = studio(renderer, true);
	scene.environmentIntensity = 1.3;
	const key = new THREE.DirectionalLight('#f6f2ff', 0.6);
	key.position.set(-5, 6, 5);
	scene.add(key);
	const warm = new THREE.DirectionalLight('#ffc8dc', 0.3);
	warm.position.set(5, -4, 3);
	scene.add(warm);

	// 冰莲本体
	const holder = new THREE.Group();
	holder.rotation.set(-0.5, 0, 0.08);
	// 画的顺序：① 莲瓣只写深度 ② 冰羽（被莲瓣挡住的部分不画）③ 莲瓣本身层层叠透 ④ 水晶
	const { petals, fronds } = buildLotus();
	const iceMat = createBloomMaterial({ look: 'pearl' }).material;
	const depthOnly = new THREE.Mesh(petals, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: THREE.DoubleSide }));
	depthOnly.renderOrder = 0;
	const frondMesh = new THREE.Mesh(fronds, iceMat);
	frondMesh.renderOrder = 1;
	const petalMat = iceMat.clone();
	petalMat.onBeforeCompile = iceMat.onBeforeCompile;
	petalMat.customProgramCacheKey = iceMat.customProgramCacheKey;
	petalMat.depthTest = false;
	const petalMesh = new THREE.Mesh(petals, petalMat);
	petalMesh.renderOrder = 2;
	holder.add(depthOnly, frondMesh, petalMesh);
	const crystal = new THREE.Mesh(
		buildCrystal(),
		new THREE.MeshPhysicalMaterial({ color: '#f4eeff', roughness: 0.04, flatShading: true, transparent: true, opacity: 0.82, iridescence: 0.7, iridescenceIOR: 1.35, clearcoat: 1, envMapIntensity: 2.2, emissive: new THREE.Color('#5a4a70'), depthWrite: false }),
	);
	crystal.renderOrder = 3;
	crystal.material.depthTest = false;
	crystal.position.z = 0.06;
	holder.add(crystal);
	scene.add(holder);

	const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

	// 漂浮的冰瓣：稀疏、半透明，分布在不同深度；左下角一片很大的、离镜头很近（会被景深虚化）
	const shardMat = createBloomMaterial({ look: 'pearl' }).material;
	const shard = (len: number, seed: number, mat = shardMat) => {
		const g = placeSheet(sheetGeometry({ length: len, width: len * 0.36, thickness: 0.02, profile: PROFILES.pointed, bend: 0.5, cup: 0.25, nu: 16, nv: 6 }), { angle: seed * 2.1, pitch: 0.6 + (seed % 3) * 0.5, roll: seed * 0.7 });
		g.setAttribute('aFrost', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(0.35), 1));
		g.center();
		const m = new THREE.Mesh(g, mat);
		m.renderOrder = 4;
		scene.add(m);
		return m;
	};
	// 位置用屏幕坐标（-1..1）+ 离镜头的距离来定，构图变了也跟着走
	const shards: { m: THREE.Mesh; sx: number; sy: number; dist: number }[] = [
		{ m: shard(0.34, 1), sx: -0.42, sy: 0.62, dist: 6.5 },
		{ m: shard(0.22, 2), sx: -0.3, sy: -0.32, dist: 7.2 },
		{ m: shard(0.26, 3), sx: 0.86, sy: 0.5, dist: 9.5 },
		{ m: shard(0.3, 4), sx: 0.82, sy: -0.42, dist: 7.8 },
		{ m: shard(0.18, 5), sx: 0.25, sy: 0.82, dist: 10.5 },
	];
	// 左下角很近的大冰瓣（会被景深虚化）；窄屏上会压到按钮，不放
	if (!mobile) {
		const faint = createBloomMaterial({ look: 'pearl' });
		faint.uniforms.uAlphaBase.value = 0.05;
		faint.uniforms.uAlphaK.value = 0.55;
		faint.uniforms.uRimK.value = 0.15;
		const big = shard(0.9, 6, faint.material);
		big.rotation.set(0.9, 0.3, 0.75);
		shards.push({ m: big, sx: -0.72, sy: -0.86, dist: 3 });
	}

	const composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	const bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0022, maxblur: 0.012 });
	composer.addPass(bokeh);
	const glow = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.24, 0.6, 0.74);
	composer.addPass(glow);
	composer.addPass(new OutputPass());

	const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
	function layout() {
		const W = canvas.clientWidth;
		const H = canvas.clientHeight;
		if (!W || !H) return;
		renderer.setSize(W, H, false);
		composer.setSize(W, H);
		glow.resolution.set(W, H);
		camera.aspect = W / H;

		const c = canvas.getBoundingClientRect();
		const t = text.getBoundingClientRect();
		const headBottom = header ? header.getBoundingClientRect().bottom - c.top : 60;
		let cx: number, cy: number, r: number;
		if (W >= 900) {
			// 桌面：冰莲在文字右边的空间里，最多占满高度的 ~90%
			const left = t.right - c.left + W * 0.02;
			cx = left + (W - left) * 0.5;
			cy = H * 0.5;
			r = Math.min(H * 0.52, (W - left) * 0.58);
		} else {
			// 手机/窄屏：冰莲在标题上方
			const top = headBottom + 4;
			const bottom = t.top - c.top - 8;
			cx = W / 2;
			cy = (top + bottom) / 2;
			r = Math.min((bottom - top) * 0.55, W * 0.6);
		}
		const dist = (R_WORLD * H) / (2 * r * tanHalf) * 0.92;
		camera.position.set(0, 0, dist);
		camera.lookAt(0, 0, 0);
		camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
		camera.updateProjectionMatrix();
		bokeh.uniforms['focus'].value = dist;
		bokeh.uniforms['aspect'].value = W / H;

		// 漂浮冰瓣按屏幕位置反投影到对应深度
		camera.updateMatrixWorld();
		for (const s of shards) {
			const p = new THREE.Vector3(s.sx, s.sy, 0.5).unproject(camera).sub(camera.position).normalize();
			s.m.position.copy(camera.position).addScaledVector(p, s.dist * (dist / 8.4));
		}
		composer.render();
	}

	layout();
	onFirstFrame?.();
	let raf = 0;
	const onResize = () => {
		cancelAnimationFrame(raf);
		raf = requestAnimationFrame(layout);
	};
	window.addEventListener('resize', onResize);
	document.fonts?.ready.then(onResize);
}
