import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildSnowflake, mulberry32, shardGeometry } from './geometry';
import { createIceMaterial } from './ice';

// ---------------------------------------------------------------------------
// 时间线（秒），一轮约 24 秒：
//   晶核出现、主臂伸出、晶片展开、侧枝从主臂上连续长出 12s → 成形后静静呼吸 5s
//   → 像花合拢一样收回晶核 5.5s → 晶核停留 1.2s → 下一片
// 收回到只剩晶核时才换新的形状，看不到任何跳变。
// ---------------------------------------------------------------------------
const GROW = 12;
const HOLD = 5;
const RECEDE = 5.5;
const REST = 1.2;
const CYCLE = GROW + HOLD + RECEDE + REST;

const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

/** 给定一轮里的时间，返回生长进度 0..1 */
function growthAt(t: number) {
	// 接近匀速、两头柔和：可见的生长均匀地铺满整个 12 秒，而不是前几秒就长完
	if (t < GROW) return (t / GROW) * 0.45 + easeInOutSine(t / GROW) * 0.55;
	if (t < GROW + HOLD) return 1;
	if (t < GROW + HOLD + RECEDE) return 1 - easeInOutSine((t - GROW - HOLD) / RECEDE);
	return 0;
}

/** 阻尼弹簧：有"重量"和惯性的跟随 */
class Spring {
	value = 0;
	velocity = 0;
	constructor(
		public stiffness = 20,
		public damping = 7,
	) {}
	step(target: number, dt: number) {
		const a = (target - this.value) * this.stiffness - this.velocity * this.damping;
		this.velocity += a * dt;
		this.value += this.velocity * dt;
		return this.value;
	}
}

function backgroundTexture() {
	const c = document.createElement('canvas');
	c.width = 1024;
	c.height = 1024;
	const g = c.getContext('2d')!;
	g.fillStyle = '#040308';
	g.fillRect(0, 0, 1024, 1024);
	const blob = (x: number, y: number, r: number, color: string) => {
		const grd = g.createRadialGradient(x, y, 0, x, y, r);
		grd.addColorStop(0, color);
		grd.addColorStop(1, 'rgba(0,0,0,0)');
		g.fillStyle = grd;
		g.fillRect(0, 0, 1024, 1024);
	};
	blob(240, 140, 620, 'rgba(46,26,70,0.45)'); // 左上的深紫
	blob(860, 880, 640, 'rgba(12,20,48,0.45)'); // 右下的午夜蓝
	blob(560, 330, 380, 'rgba(70,78,104,0.22)'); // 雪花身后一点中性的冷光，让透过冰的折射有东西可看
	blob(680, 460, 160, 'rgba(120,90,70,0.06)'); // 一点点暖色
	const img = g.getImageData(0, 0, 1024, 1024);
	const d = img.data;
	for (let i = 0; i < d.length; i += 4) {
		const n = (Math.random() - 0.5) * 3;
		d[i] += n;
		d[i + 1] += n;
		d[i + 2] += n;
	}
	g.putImageData(img, 0, 0);
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

/**
 * 摄影棚环境：只有大块的柔光板，没有小而亮的点光源，所以冰面上是成片、柔和的反光，而不是闪点。
 * 冷色为主，底部和右侧各一块很淡的暖色板，给冰面一点暖色点缀。
 */
function studioEnvironment(renderer: THREE.WebGLRenderer) {
	const env = new THREE.Scene();
	env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.01, 0.009, 0.02), side: THREE.BackSide })));
	const panel = (w: number, h: number, rgb: [number, number, number], k: number, pos: [number, number, number]) => {
		const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(rgb[0] * k, rgb[1] * k, rgb[2] * k), side: THREE.DoubleSide }));
		m.position.set(...pos);
		m.lookAt(0, 0, 0);
		env.add(m);
	};
	// 产品摄影式布光：
	//   左上方一块大而柔的主光；背后两侧冷银色的轮廓光（细长灯条，只在切面边缘留下一线高光）；
	//   顶上一条细灯条勾出棱线；右下一条很淡的暖色反光；其余全是暗的"负补光"，保住对比。
	panel(14, 9, [1, 1, 1], 3.4, [-9, 9, 7]); // 主光：左上前方，大而柔
	panel(18, 0.7, [1, 1, 1], 9, [-1, 12, 3]); // 顶部细灯条：勾出棱线的细高光
	panel(1.6, 16, [0.82, 0.88, 1], 11, [8, 2, -10]); // 右后冷银轮廓光
	panel(1.4, 14, [0.85, 0.9, 1], 9, [-8, 3, -9]); // 左后冷银轮廓光
	panel(14, 0.9, [0.88, 0.92, 1], 7, [0, 9, -11]);
	panel(3, 12, [0.8, 0.86, 0.98], 2.2, [-2, 1, -12]); // 正后方一块窄柔光：透过清冰折射出来 // 背后上方一条
	panel(7, 0.9, [1, 0.82, 0.66], 1.8, [8, -9, 6]); // 右下很淡的暖色反光
	const pmrem = new THREE.PMREMGenerator(renderer);
	const tex = pmrem.fromScene(env, 0.04).texture;
	pmrem.dispose();
	env.traverse((o) => {
		if (o instanceof THREE.Mesh) {
			o.geometry.dispose();
			(o.material as THREE.Material).dispose();
		}
	});
	return tex;
}

/**
 * 只透过冰才看得见的背光板：放在雪花后面，正常画面里完全不画，只在 three 渲染"透射缓冲"时出现。
 * 于是冰的折射里有光在流动（像摄影棚里从背后打光的冰雕），而背景本身保持暗。
 */
function createBacklight() {
	const uniforms = { uShow: { value: 0 }, uTime: { value: 0 } };
	const mat = new THREE.ShaderMaterial({
		uniforms,
		depthWrite: false,
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
		fragmentShader: /* glsl */ `
			uniform float uShow; uniform float uTime;
			varying vec2 vUv;
			void main(){
				if (uShow < 0.5) discard;
				vec2 p = vUv - 0.5;
				float r = length(p);
				// 冷色的大柔光，右下带一点暖色；几道很淡的斜向光带，让折射里有明暗变化
				vec3 col = vec3(0.2, 0.215, 0.24) * exp(-r * r * 10.0);
				col += vec3(0.6, 0.42, 0.3) * 0.12 * exp(-dot(p - vec2(0.14, -0.12), p - vec2(0.14, -0.12)) * 40.0);
				float bands = 0.5 + 0.5 * sin((p.x * 0.8 + p.y) * 22.0 + uTime * 0.15);
				float bands2 = 0.5 + 0.5 * sin((p.x - p.y * 0.6) * 15.0 - uTime * 0.11 + 1.3);
				col *= 0.15 + 1.6 * pow(bands * bands2, 2.0);
				col += vec3(0.008, 0.01, 0.022);
				gl_FragColor = vec4(col, 1.0);
			}`,
	});
	const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), mat);
	mesh.frustumCulled = false;
	return { mesh, uniforms };
}

/** 景深粒子：离焦平面越远，越大越淡，像镜头里的虚化雪尘 */
function createDust(count: number) {
	const geo = new THREE.BufferGeometry();
	const pos = new Float32Array(count * 3);
	const seed = new Float32Array(count * 4);
	const rnd = mulberry32(7);
	for (let i = 0; i < count; i++) {
		const z = -9 + Math.pow(rnd(), 0.8) * 13; // -9 .. 4
		const spread = 4 + (4 - z) * 0.55;
		pos.set([(rnd() - 0.5) * spread * 2.2, (rnd() - 0.5) * spread * 1.5, z], i * 3);
		seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
	}
	geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
	const mat = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		uniforms: { uTime: { value: 0 }, uPixel: { value: 1 }, uFocus: { value: 0.0 }, uFade: { value: 1 } },
		vertexShader: /* glsl */ `
			attribute vec4 aSeed;
			uniform float uTime; uniform float uPixel; uniform float uFocus;
			varying float vAlpha; varying float vSoft;
			void main(){
				vec3 p = position;
				float t = uTime * (0.04 + aSeed.x * 0.05);
				// 每颗粒子各自缓慢漂移：向下飘一点，左右轻轻摆
				p.y = mod(p.y - t * 3.0 + 20.0, 40.0) - 20.0;
				p.x += sin(uTime * 0.13 + aSeed.y * 6.283) * 0.35;
				p.z += sin(uTime * 0.09 + aSeed.z * 6.283) * 0.2;
				vec4 mv = modelViewMatrix * vec4(p, 1.0);
				gl_Position = projectionMatrix * mv;
				float dist = -mv.z;
				float coc = abs(dist - (9.0 - uFocus)) ; // 离焦量
				float size = (0.018 + aSeed.w * 0.03 + coc * 0.03) * uPixel * 900.0 / dist;
				gl_PointSize = clamp(size, 1.5, 90.0);
				vSoft = clamp(coc * 0.35, 0.0, 1.0);
				float twinkle = 1.0;
				vAlpha = (0.55 / (1.0 + coc * coc * 0.6)) * twinkle * (0.4 + aSeed.w * 0.6);
			}`,
		fragmentShader: /* glsl */ `
			uniform float uFade;
			varying float vAlpha; varying float vSoft;
			void main(){
				vec2 c = gl_PointCoord - 0.5;
				float r = length(c) * 2.0;
				float edge = mix(0.15, 0.95, vSoft);
				float a = 1.0 - smoothstep(1.0 - edge, 1.0, r);
				// 虚化的光斑边缘稍亮一点，像真实镜头的 bokeh
				a *= mix(1.0, 0.6 + 0.4 * smoothstep(0.5, 0.95, r), vSoft);
				gl_FragColor = vec4(vec3(0.86, 0.87, 1.0), a * vAlpha * uFade);
			}`,
	});
	return new THREE.Points(geo, mat);
}


/** 离焦的前景碎冰：镜头前很近、完全虚掉的六角形光斑，带来前后纵深 */
function createForeground(count: number) {
	const c = document.createElement('canvas');
	c.width = c.height = 256;
	const g = c.getContext('2d')!;
	g.filter = 'blur(22px)';
	g.fillStyle = 'rgba(225,232,245,1)';
	g.beginPath();
	for (let i = 0; i < 6; i++) {
		const a = (i * Math.PI) / 3 + 0.3;
		const x = 128 + Math.cos(a) * 82;
		const y = 128 + Math.sin(a) * 60;
		i ? g.lineTo(x, y) : g.moveTo(x, y);
	}
	g.closePath();
	g.fill();
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	const rnd = mulberry32(5);
	return Array.from({ length: count }, (_, i) => {
		const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.012 + rnd() * 0.014 });
		const sp = new THREE.Sprite(mat);
		const side = i % 2 ? 1 : -1;
		const base = new THREE.Vector3(side * (1.6 + rnd() * 1.8), (rnd() - 0.5) * 2.6, 3.2 + rnd() * 2.2);
		const size = 0.9 + rnd() * 1.0;
		sp.scale.set(size, size, 1);
		mat.rotation = rnd() * 6;
		return { sp, base, ph: rnd() * 6.28, f: 0.03 + rnd() * 0.04, spin: (rnd() - 0.5) * 0.06 };
	});
}

export interface SnowflakeOptions {
	canvas: HTMLCanvasElement;
	reducedMotion: boolean;
	mobile: boolean;
	onFirstFrame?: () => void;
	/** 调试用：固定在某个时间点（秒），方便截图检查 */
	freezeAt?: number | null;
}

export function startSnowflake({ canvas, reducedMotion, mobile, onFirstFrame, freezeAt = null }: SnowflakeOptions) {
	// 调试参数：?sf_seed=123 固定形状，?sf_az=0.6 固定镜头方位角，?sf_nobloom 关掉辉光
	const qs = new URLSearchParams(location.search);
	const debugSeed = qs.get('sf_seed');
	const debugAz = qs.get('sf_az');
	const noBloom = qs.has('sf_nobloom');

	const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', alpha: false });
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.1;
	const maxDpr = mobile ? 1.5 : 2;
	let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
	renderer.setPixelRatio(dpr);

	const scene = new THREE.Scene();
	scene.background = backgroundTexture();
	scene.environment = studioEnvironment(renderer);
	scene.environmentIntensity = 1.5;

	const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

	// 一盏很淡的暖色侧光，给冷色的冰一点暖色点缀
	const warm = new THREE.DirectionalLight('#ffc9a0', 0.35);
	warm.position.set(5, -2, 3);
	scene.add(warm);

	// ---- 雪花 ----
	const R = 1.55;
	const { material, uniforms } = createIceMaterial({ growth: true });
	let seed = debugSeed ? Number(debugSeed) : Math.floor(Math.random() * 1e9);
	let geometry = buildSnowflake(seed, R);
	const flake = new THREE.Mesh(geometry, material);
	const holder = new THREE.Group(); // 构图倾斜 + 鼠标
	const spinner = new THREE.Group(); // 极慢的自转
	spinner.add(flake);
	holder.add(spinner);
	scene.add(holder);

	const backlight = createBacklight();
	scene.add(backlight.mesh);

	// ---- 漂浮的小冰晶：各自的轨迹和带惯性的旋转 ----
	const shardCount = mobile ? 4 : 7;
	const { material: shardMat } = createIceMaterial({ growth: false });
	const shards = new THREE.InstancedMesh(shardGeometry(), shardMat, shardCount);
	const shardRnd = mulberry32(42);
	const shardData = Array.from({ length: shardCount }, (_, i) => {
		const side = i % 2 ? 1 : -1;
		const axis = new THREE.Vector3(shardRnd() - 0.5, shardRnd() - 0.5, shardRnd() - 0.5).normalize();
		return {
			x: side * (2.6 + shardRnd() * 2.8),
			y: (shardRnd() - 0.5) * 5,
			z: -5 + shardRnd() * 6,
			s: 0.1 + shardRnd() * 0.12,
			vy: 0.03 + shardRnd() * 0.05,
			ph: shardRnd() * 6.28,
			fx: 0.07 + shardRnd() * 0.08,
			axis,
			spin: 0.12 + shardRnd() * 0.2,
			q: new THREE.Quaternion().setFromEuler(new THREE.Euler(shardRnd() * 6, shardRnd() * 6, shardRnd() * 6)),
		};
	});
	scene.add(shards);
	const dummy = new THREE.Object3D();
	const tmpQ = new THREE.Quaternion();
	const tmpAxis = new THREE.Vector3();

	const dust = createDust(mobile ? 50 : 110);
	const fore = createForeground(mobile ? 2 : 3);
	fore.forEach((f) => scene.add(f.sp));
	scene.add(dust);
	const dustMat = dust.material as THREE.ShaderMaterial;

	// ---- 后期：很轻的 bloom，只让最亮的反光有一点空气感；关掉也成立 ----
	const composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 0.82);
	composer.addPass(bloom);
	composer.addPass(new OutputPass());

	// 背光板只在透射缓冲里画：那时的渲染目标既不是屏幕，也不是后期合成用的缓冲
	backlight.mesh.onBeforeRender = (r) => {
		const rt = r.getRenderTarget();
		backlight.uniforms.uShow.value = rt && rt !== composer.renderTarget1 && rt !== composer.renderTarget2 ? 1 : 0;
	};

	// ---- 尺寸 ----
	let W = 1, H = 1;
	function resize() {
		W = window.innerWidth;
		H = window.innerHeight;
		renderer.setSize(W, H, false);
		composer.setPixelRatio(dpr);
		composer.setSize(W, H);
		bloom.resolution.set(W * 0.5, H * 0.5);
		camera.aspect = W / H;
		camera.fov = W / H < 0.8 ? 42 : 30;
		layout();
		dustMat.uniforms.uPixel.value = (dpr * H) / 900;
	}

	// ---- 构图：雪花只待在导航栏和标题之间的那块区域里，完全长开时也不会压到文字 ----
	// 算出这块区域的中心和能用的半径，用镜头距离控制大小，用 view offset 把它挪到区域中心
	let fitDist = 9;
	function layout() {
		const navBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 64;
		const h1 = document.querySelector('.hero h1');
		const headTop = h1 ? h1.getBoundingClientRect().top + window.scrollY : H * 0.7;
		const top = Math.max(navBottom, 48) + 16;
		const bottom = Math.max(top + 120, headTop - 28);
		const cy = (top + bottom) / 2;
		const k = Math.tan((camera.fov * Math.PI) / 360) / (H / 2); // 每像素对应的"单位距离"
		const halfV = (bottom - top) / 2;
		const halfH = W * 0.46;
		// 雪花完全长开时，屏幕上竖向半径约 1.65、横向半径约 1.75（世界单位，含倾斜和透视余量）
		fitDist = Math.max(1.65 / (k * halfV), 1.75 / (k * halfH));
		camera.setViewOffset(W, H, 0, H / 2 - cy, W, H);
		camera.updateProjectionMatrix();
	}
	resize();
	window.addEventListener('resize', resize);
	// 字体加载完标题位置可能会变，再排一次
	document.fonts?.ready.then(resize);

	// ---- 鼠标：弹簧阻尼 + 惯性 ----
	const pointer = { x: 0, y: 0, active: false };
	const tiltX = new Spring(9, 5);
	const tiltY = new Spring(9, 5);
	const orbit = new Spring(4, 3.6);
	const lift = new Spring(4, 3.6);
	if (!reducedMotion) {
		window.addEventListener('pointermove', (e) => {
			if (e.pointerType === 'touch') return;
			pointer.x = (e.clientX / W) * 2 - 1;
			pointer.y = (e.clientY / H) * 2 - 1;
			pointer.active = true;
		});
		document.addEventListener('pointerleave', () => (pointer.active = false));
		window.addEventListener('blur', () => (pointer.active = false));
	}

	// ---- 主循环 ----
	const clock = new THREE.Timer();
	let elapsed = reducedMotion ? GROW + 1 : 0;
	let lastCycle = 0;
	let frames = 0;
	let slowFrames = 0;
	let bloomOn = !noBloom;
	let running = true;
	let raf = 0;

	function render() {
		if (bloomOn) composer.render();
		else renderer.render(scene, camera);
	}

	function frame() {
		clock.update();
		const dt = Math.min(clock.getDelta(), 1 / 20);
		if (freezeAt != null) elapsed = freezeAt;
		else if (!reducedMotion) elapsed += dt;
		const time = elapsed;

		const cycle = Math.floor(time / CYCLE);
		const tc = reducedMotion ? GROW + 1 : time - cycle * CYCLE;
		if (cycle !== lastCycle && !debugSeed) {
			// 此刻雪花已经收回晶核，换一片新形状看不出来
			lastCycle = cycle;
			seed = (seed * 16807 + 11) % 2147483647;
			const next = buildSnowflake(seed, R);
			flake.geometry = next;
			geometry.dispose();
			geometry = next;
		}
		const g = growthAt(tc);
		uniforms.uGrow.value = g;
		uniforms.uTime.value = time;
		uniforms.uAnimate.value = reducedMotion ? 0 : 1;

		// 构图：雪花斜着摆，能看到冰晶的厚度；自转极慢，只是让切面上的反光缓缓流动
		spinner.rotation.z = time * 0.012 + Math.sin(time * 0.13) * 0.05;
		const m = reducedMotion ? 0 : 1;
		const tx = tiltX.step(pointer.active ? pointer.y * 0.28 : 0, dt);
		const ty = tiltY.step(pointer.active ? pointer.x * 0.36 : 0, dt);
		holder.rotation.set(-0.62 + tx + Math.sin(time * 0.19) * 0.04 * m, 0.22 + ty + Math.sin(time * 0.13) * 0.05 * m, 0.08);
		holder.position.y = Math.sin(time * 0.35) * 0.03 * m;
		// 鼠标的惯性也传到冰晶内部：弹簧速度让各根臂轻微地"拖后"
		uniforms.uSway.value.set(-tiltY.velocity * 0.6, tiltX.velocity * 0.6);

		// 镜头：围着雪花缓慢环绕，生长时推近一点
		const az = debugAz != null ? Number(debugAz) : Math.sin(time * 0.06) * 0.32 * m + orbit.step(pointer.active ? pointer.x * 0.18 : 0, dt);
		const el = 0.06 + lift.step(pointer.active ? -pointer.y * 0.1 : 0, dt);
		const dist = fitDist * (1 + 0.08 * (1 - easeInOutSine(g)));
		camera.position.set(Math.sin(az) * dist * Math.cos(el), Math.sin(el) * dist, Math.cos(az) * dist * Math.cos(el));
		camera.lookAt(0, 0, 0);
		// 背光板始终在雪花正后方、面向镜头
		backlight.mesh.position.set(0, 0, 0).addScaledVector(camera.position.clone().normalize(), -2.2);
		backlight.mesh.quaternion.copy(camera.quaternion);
		backlight.uniforms.uTime.value = time;

		// 碎冰：各自漂移，绕自己的轴带惯性地慢慢转
		for (let i = 0; i < shardCount; i++) {
			const s = shardData[i];
			const y = ((s.y + time * s.vy + 6) % 12) - 6;
			dummy.position.set(s.x + Math.sin(time * s.fx + s.ph) * 0.3, y, s.z + Math.cos(time * s.fx * 0.7 + s.ph) * 0.3);
			tmpAxis.copy(s.axis).applyAxisAngle(new THREE.Vector3(0, 1, 0), time * 0.05 + s.ph);
			tmpQ.setFromAxisAngle(tmpAxis, time * s.spin);
			dummy.quaternion.copy(s.q).premultiply(tmpQ);
			dummy.scale.setScalar(s.s);
			dummy.updateMatrix();
			shards.setMatrixAt(i, dummy.matrix);
		}
		shards.instanceMatrix.needsUpdate = true;
		dustMat.uniforms.uTime.value = time;
		for (const f of fore) {
			f.sp.position.set(f.base.x + Math.sin(time * f.f + f.ph) * 0.35, f.base.y + Math.cos(time * f.f * 0.8 + f.ph) * 0.25, f.base.z);
			f.sp.material.rotation += f.spin * dt;
		}

		render();

		// ---- 自适应画质：太卡就降分辨率，再卡就关 bloom ----
		frames++;
		if (frames > 30 && frames < 400) {
			if (dt > 1 / 40) slowFrames++;
			if (slowFrames > 25) {
				slowFrames = 0;
				if (dpr > 1) {
					dpr = Math.max(1, dpr - 0.5);
					renderer.setPixelRatio(dpr);
					resize();
				} else if (bloomOn) {
					bloomOn = false;
				}
			}
		}
		if (frames === 2) onFirstFrame?.();
		if (running && !reducedMotion) raf = requestAnimationFrame(frame);
	}

	document.addEventListener('visibilitychange', () => {
		if (document.hidden) {
			running = false;
			cancelAnimationFrame(raf);
		} else if (!running && !reducedMotion) {
			running = true;
			clock.update();
			raf = requestAnimationFrame(frame);
		}
	});

	if (reducedMotion) {
		let n = 0;
		const settle = () => {
			frame();
			if (++n < 8) requestAnimationFrame(settle);
		};
		requestAnimationFrame(settle);
		window.addEventListener('resize', () => requestAnimationFrame(() => frame()));
	} else {
		raf = requestAnimationFrame(frame);
	}
}
