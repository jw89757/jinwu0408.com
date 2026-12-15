import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { buildCrystal, buildDesign, type DesignId } from './designs';
import { createBloomMaterial } from './material';
import { placeSheet, sheetGeometry, PROFILES } from './sheet';
import { background, studio } from './stage';

// 静态方案的渲染页：/lab/?d=A&view=front|three|close
// 和正式首页用同一套渲染（Three.js、同样的材质和灯光），只是不做动画，方便逐个比较。

export function startLab(canvas: HTMLCanvasElement) {
	const q = new URLSearchParams(location.search);
	const id = (q.get('d') || 'A') as DesignId;
	const view = q.get('view') || 'three';
	const noBloom = q.has('nobloom');
	const pearl = id === 'D';

	const W = window.innerWidth;
	const H = window.innerHeight;
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.setSize(W, H, false);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.1;

	const scene = new THREE.Scene();
	scene.background = background(pearl);
	scene.environment = studio(renderer, pearl);
	scene.environmentIntensity = 1.3;
	const key = new THREE.DirectionalLight('#f4f6ff', 0.6);
	key.position.set(-5, 6, 5);
	scene.add(key);
	const warm = new THREE.DirectionalLight('#ffc8a0', 0.25);
	warm.position.set(5, -4, 3);
	scene.add(warm);

	const { material } = createBloomMaterial({ look: pearl ? 'pearl' : 'ice' });
	const sculpture = new THREE.Mesh(buildDesign(id), material);
	sculpture.renderOrder = 1;
	const holder = new THREE.Group();
	holder.add(sculpture);
	if (pearl) {
		const crystal = new THREE.Mesh(
			buildCrystal(),
			new THREE.MeshPhysicalMaterial({ color: '#f4eeff', roughness: 0.04, metalness: 0, flatShading: true, transparent: true, opacity: 0.82, iridescence: 0.7, iridescenceIOR: 1.35, clearcoat: 1, envMapIntensity: 2.2, emissive: new THREE.Color('#5a4a70'), depthWrite: false }),
		);
		crystal.renderOrder = 2;
		holder.add(crystal);
	}
	scene.add(holder);

	// 稀疏的半透明小冰片（不是深色多边形），分布在不同深度
	const frag = createBloomMaterial({ look: pearl ? 'pearl' : 'ice' }).material;
	const rnd = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
	for (let i = 0; i < 6; i++) {
		const g = placeSheet(sheetGeometry({ length: 0.3 + rnd() * 0.25, width: 0.12 + rnd() * 0.08, thickness: 0.02, profile: PROFILES.leaf, bend: 0.4, cup: 0.2, nu: 14, nv: 6 }), { angle: rnd() * 6, pitch: rnd() * 2, roll: rnd() * 2 });
		g.setAttribute('aFrost', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(0.4), 1));
		const m = new THREE.Mesh(g, frag);
		const side = i % 2 ? 1 : -1;
		m.position.set(side * (2.4 + rnd() * 2), (rnd() - 0.5) * 3, -3 + rnd() * 5.5);
		scene.add(m);
	}

	const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
	const target = new THREE.Vector3(0, 0, 0.15);
	if (view === 'front' && pearl) {
		holder.rotation.set(-0.5, 0, 0.08);
		camera.position.set(0, 0.2, 8.4);
	} else if (view === 'front') {
		holder.rotation.set(-0.12, 0, 0);
		camera.position.set(0, 0.2, 7.6);
	} else if (view === 'close') {
		holder.rotation.set(-0.7, 0.1, 0.25);
		camera.position.set(1.2, 0.9, 4.0);
		target.set(0.55, 0.15, 0.1);
	} else {
		holder.rotation.set(-1.02, 0.22, 0.2);
		camera.position.set(1.4, 0.9, 7.4);
	}
	camera.lookAt(target);

	const composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	const focus = camera.position.distanceTo(target);
	composer.addPass(new BokehPass(scene, camera, { focus, aperture: view === 'close' ? 0.004 : 0.0015, maxblur: 0.008 }));
	if (!noBloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), pearl ? 0.32 : 0.2, 0.6, pearl ? 0.7 : 0.78));
	composer.addPass(new OutputPass());
	composer.render();
	composer.render();
	document.body.dataset.ready = '1';
}
