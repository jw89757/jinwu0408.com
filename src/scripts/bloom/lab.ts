import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { buildDesign, type DesignId } from './designs';
import { createBloomMaterial } from './material';
import { placeSheet, sheetGeometry, PROFILES } from './sheet';

// 静态方案的渲染页：/lab/?d=A&view=front|three|close
// 和正式首页用同一套渲染（Three.js、同样的材质和灯光），只是不做动画，方便逐个比较。

function background() {
	const c = document.createElement('canvas');
	c.width = c.height = 1024;
	const g = c.getContext('2d')!;
	// 深黑梅子色 → 右下的午夜蓝
	const lin = g.createLinearGradient(0, 0, 1024, 1024);
	lin.addColorStop(0, '#0d0710');
	lin.addColorStop(0.55, '#07060c');
	lin.addColorStop(1, '#060a18');
	g.fillStyle = lin;
	g.fillRect(0, 0, 1024, 1024);
	const blob = (x: number, y: number, r: number, color: string) => {
		const grd = g.createRadialGradient(x, y, 0, x, y, r);
		grd.addColorStop(0, color);
		grd.addColorStop(1, 'rgba(0,0,0,0)');
		g.fillStyle = grd;
		g.fillRect(0, 0, 1024, 1024);
	};
	blob(230, 160, 560, 'rgba(48,20,46,0.5)'); // 左上梅子色
	blob(880, 900, 620, 'rgba(14,24,60,0.55)'); // 右下午夜蓝
	blob(512, 470, 380, 'rgba(60,64,92,0.22)'); // 雕塑身后一点空气感
	const img = g.getImageData(0, 0, 1024, 1024);
	for (let i = 0; i < img.data.length; i += 4) {
		const n = (Math.random() - 0.5) * 3;
		img.data[i] += n;
		img.data[i + 1] += n;
		img.data[i + 2] += n;
	}
	g.putImageData(img, 0, 0);
	const t = new THREE.CanvasTexture(c);
	t.colorSpace = THREE.SRGBColorSpace;
	return t;
}

function studio(renderer: THREE.WebGLRenderer) {
	const env = new THREE.Scene();
	env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.008, 0.006, 0.012), side: THREE.BackSide })));
	const panel = (w: number, h: number, rgb: [number, number, number], k: number, p: [number, number, number]) => {
		const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(rgb[0] * k, rgb[1] * k, rgb[2] * k), side: THREE.DoubleSide }));
		m.position.set(...p);
		m.lookAt(0, 0, 0);
		env.add(m);
	};
	panel(16, 11, [1, 1, 1], 2.2, [-9, 9, 8]); // 左上方的大柔光（主光）
	panel(2, 16, [0.78, 0.86, 1], 7, [9, 2, -9]); // 右后银蓝轮廓光
	panel(1.6, 14, [0.82, 0.88, 1], 5, [-9, 3, -8]); // 左后银蓝轮廓光
	panel(16, 1.2, [0.85, 0.9, 1], 4, [0, 11, -6]); // 顶后方一条
	panel(8, 1.4, [1, 0.8, 0.64], 1.4, [7, -8, 7]); // 右下很淡的暖色反光
	panel(10, 7, [0.55, 0.6, 0.8], 0.5, [0, -3, 12]); // 镜头一侧很淡的补光
	const pm = new THREE.PMREMGenerator(renderer);
	const tex = pm.fromScene(env, 0.05).texture;
	pm.dispose();
	return tex;
}

export function startLab(canvas: HTMLCanvasElement) {
	const q = new URLSearchParams(location.search);
	const id = (q.get('d') || 'A') as DesignId;
	const view = q.get('view') || 'three';
	const noBloom = q.has('nobloom');

	const W = window.innerWidth;
	const H = window.innerHeight;
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.setSize(W, H, false);
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.1;

	const scene = new THREE.Scene();
	scene.background = background();
	scene.environment = studio(renderer);
	scene.environmentIntensity = 1.3;
	const key = new THREE.DirectionalLight('#f4f6ff', 0.6);
	key.position.set(-5, 6, 5);
	scene.add(key);
	const warm = new THREE.DirectionalLight('#ffc8a0', 0.25);
	warm.position.set(5, -4, 3);
	scene.add(warm);

	const { material } = createBloomMaterial();
	const sculpture = new THREE.Mesh(buildDesign(id), material);
	sculpture.renderOrder = 1;
	const holder = new THREE.Group();
	holder.add(sculpture);
	scene.add(holder);

	// 稀疏的半透明小冰片（不是深色多边形），分布在不同深度
	const frag = createBloomMaterial().material;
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
	if (view === 'front') {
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
	if (!noBloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.2, 0.6, 0.78));
	composer.addPass(new OutputPass());
	composer.render();
	composer.render();
	document.body.dataset.ready = '1';
}
