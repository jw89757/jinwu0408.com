import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildSnowflake, mulberry32, shardGeometry } from './geometry';
import { createIceMaterial, createShardMaterial } from './material';

// ---------------------------------------------------------------------------
// 时间线（秒）。一轮大约 18 秒：
//   生长 9.5s → 成形后停留 3.6s → 慢慢"消融"回晶核 4.2s → 晶核静静漂浮 1.4s → 新的一片
// 消融到只剩晶核时才换新的雪花形状，所以看不到任何跳变。
// ---------------------------------------------------------------------------
const GROW = 9.5;
const HOLD = 3.6;
const RECEDE = 4.2;
const REST = 1.4;
const CYCLE = GROW + HOLD + RECEDE + REST;

const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const easeOutQuad = (t: number) => 1 - (1 - t) * (1 - t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** 给定一轮里的时间，返回生长进度 0..1 */
function growthAt(t: number) {
	if (t < GROW) return easeOutQuad(t / GROW) * 0.15 + easeInOutSine(t / GROW) * 0.85;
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
	g.fillStyle = '#050409';
	g.fillRect(0, 0, 1024, 1024);
	const blob = (x: number, y: number, r: number, color: string) => {
		const grd = g.createRadialGradient(x, y, 0, x, y, r);
		grd.addColorStop(0, color);
		grd.addColorStop(1, 'rgba(0,0,0,0)');
		g.fillStyle = grd;
		g.fillRect(0, 0, 1024, 1024);
	};
	blob(240, 140, 620, 'rgba(58,32,92,0.55)'); // 左上的深紫
	blob(860, 880, 640, 'rgba(14,26,64,0.55)'); // 右下的午夜蓝
	blob(512, 470, 360, 'rgba(70,58,120,0.18)'); // 雪花背后一点点光
	// 极轻的颗粒，避免色带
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

function glowTexture() {
	const c = document.createElement('canvas');
	c.width = c.height = 256;
	const g = c.getContext('2d')!;
	const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
	grd.addColorStop(0, 'rgba(255,255,255,1)');
	grd.addColorStop(0.35, 'rgba(255,255,255,0.35)');
	grd.addColorStop(1, 'rgba(255,255,255,0)');
	g.fillStyle = grd;
	g.fillRect(0, 0, 256, 256);
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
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
				float twinkle = 0.75 + 0.25 * sin(uTime * (0.5 + aSeed.x) + aSeed.y * 30.0);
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

export interface SnowflakeOptions {
	canvas: HTMLCanvasElement;
	reducedMotion: boolean;
	mobile: boolean;
	onFirstFrame?: () => void;
	/** 调试用：固定在某个时间点（秒），方便截图检查 */
	freezeAt?: number | null;
}

export function startSnowflake({ canvas, reducedMotion, mobile, onFirstFrame, freezeAt = null }: SnowflakeOptions) {
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', alpha: false });
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.12;
	const maxDpr = mobile ? 1.5 : 2;
	let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
	renderer.setPixelRatio(dpr);

	const scene = new THREE.Scene();
	scene.background = backgroundTexture();
	const pmrem = new THREE.PMREMGenerator(renderer);
	const room = new RoomEnvironment();
	scene.environment = pmrem.fromScene(room, 0.04).texture;
	scene.environmentIntensity = 0.35;
	// 把环境里最亮的灯板转到侧后方，避免雪花正对镜头时整片反白
	scene.environmentRotation.set(0.5, Math.PI * 0.8, 0);
	room.dispose();

	const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
	camera.position.set(0, 0, 10);

	// ---- 灯光：柔和的主光 + 两盏轮廓光 + 背后一盏淡紫色的透光 ----
	const key = new THREE.DirectionalLight('#f3f1ff', 0.55);
	key.position.set(-4, 5, 6);
	const rimA = new THREE.DirectionalLight('#8f7dff', 1.2);
	rimA.position.set(5, 2, -5);
	const rimB = new THREE.DirectionalLight('#6fa0ff', 0.8);
	rimB.position.set(-5, -3, -4);
	const back = new THREE.PointLight('#c9b8ff', 4, 14, 1.4);
	back.position.set(0.6, 1.2, -4.5);
	scene.add(key, rimA, rimB, back);

	// ---- 雪花 ----
	const R = 1.55;
	const { material, uniforms } = createIceMaterial({ mobile });
	let seed = Math.floor(Math.random() * 1e9);
	let geometry = buildSnowflake(seed, R);
	const flake = new THREE.Mesh(geometry, material);
	const holder = new THREE.Group(); // 鼠标倾斜
	const spinner = new THREE.Group(); // 自转
	spinner.add(flake);
	holder.add(spinner);
	scene.add(holder);

	// 雪花背后的柔光（体积光的感觉）
	const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#6d5bb5', transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }));
	glow.scale.set(9, 9, 1);
	glow.position.set(0, 0, -3);
	scene.add(glow);

	// ---- 漂浮的小冰晶 ----
	const shardCount = mobile ? 4 : 7;
	const shards = new THREE.InstancedMesh(shardGeometry(), createShardMaterial(), shardCount);
	const shardRnd = mulberry32(42);
	const shardData = Array.from({ length: shardCount }, (_, i) => {
		const side = i % 2 ? 1 : -1;
		return {
			x: side * (2.8 + shardRnd() * 2.6),
			y: (shardRnd() - 0.5) * 5,
			z: -5 + shardRnd() * 5,
			s: 0.12 + shardRnd() * 0.14,
			rx: shardRnd() * 6, ry: shardRnd() * 6, rz: shardRnd() * 6,
			vr: 0.05 + shardRnd() * 0.12,
			vy: 0.04 + shardRnd() * 0.06,
			ph: shardRnd() * 6.28,
		};
	});
	scene.add(shards);
	const dummy = new THREE.Object3D();

	const dust = createDust(mobile ? 110 : 240);
	scene.add(dust);
	const dustMat = dust.material as THREE.ShaderMaterial;

	// ---- 后期：柔和、范围大的 bloom，让整片雪花像花瓣一样透出光晕，而不是零星闪点 ----
	const composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.85, 0.32);
	composer.addPass(bloom);
	composer.addPass(new OutputPass());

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
		// 竖屏时把镜头拉远一点，保证整片雪花都在画面里
		camera.fov = W / H < 0.8 ? 44 : 32;
		camera.updateProjectionMatrix();
		dustMat.uniforms.uPixel.value = (dpr * H) / 900;
	}
	resize();
	window.addEventListener('resize', resize);

	// ---- 鼠标：弹簧阻尼 + 惯性 ----
	const pointer = { x: 0, y: 0, active: false };
	const tiltX = new Spring(14, 6.2);
	const tiltY = new Spring(14, 6.2);
	const camX = new Spring(6, 4.5);
	const camY = new Spring(6, 4.5);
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
	let bloomOn = true;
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

		// 当前在一轮里的哪一刻
		const cycle = Math.floor(time / CYCLE);
		const tc = reducedMotion ? GROW + 1 : time - cycle * CYCLE;
		if (cycle !== lastCycle) {
			// 此刻雪花已经缩回晶核，换一片新形状的看不出来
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

		// 自转：随生长慢慢加速一点点，成形后几乎静止，消融时再转
		spinner.rotation.z = time * 0.045 + Math.sin(time * 0.21) * 0.06;
		// 无鼠标时，雪花自己轻轻晃动，让高光在表面流动
		const idleX = Math.sin(time * 0.31) * 0.16 + Math.sin(time * 0.17) * 0.06;
		const idleY = Math.cos(time * 0.23) * 0.22;
		const tx = pointer.active ? pointer.y * 0.42 : 0;
		const ty = pointer.active ? pointer.x * 0.55 : 0;
		holder.rotation.x = tiltX.step(tx, dt) + idleX * (reducedMotion ? 0 : 1) - 0.12;
		holder.rotation.y = tiltY.step(ty, dt) + idleY * (reducedMotion ? 0 : 1);
		// 轻轻上下浮动
		holder.position.y = 0.55 + Math.sin(time * 0.4) * 0.06;

		// 镜头：生长时缓缓推近；鼠标带来一点视差
		const push = 0.9 * easeInOutSine(g);
		camera.position.x = camX.step(pointer.active ? pointer.x * 0.45 : 0, dt);
		camera.position.y = camY.step(pointer.active ? -pointer.y * 0.3 : 0, dt) + 0.1;
		camera.position.z = 10.6 - push;
		camera.lookAt(0, 0.1, 0);

		// 灯光跟着生长"亮起来"，主光的角度缓慢绕行，让高光在冰面上移动
		key.position.set(-4 + Math.sin(time * 0.15) * 2.5, 5, 6 + Math.cos(time * 0.15) * 1.5);
		back.intensity = 1.5 + g * 2;
		(glow.material as THREE.SpriteMaterial).opacity = 0.1 + g * 0.16;
		glow.position.y = holder.position.y;

		// 碎冰
		for (let i = 0; i < shardCount; i++) {
			const s = shardData[i];
			const y = ((s.y + time * s.vy + 6) % 12) - 6;
			dummy.position.set(s.x + Math.sin(time * 0.2 + s.ph) * 0.2, y, s.z);
			dummy.rotation.set(s.rx + time * s.vr, s.ry + time * s.vr * 0.7, s.rz);
			dummy.scale.setScalar(s.s);
			dummy.updateMatrix();
			shards.setMatrixAt(i, dummy.matrix);
		}
		shards.instanceMatrix.needsUpdate = true;
		dustMat.uniforms.uTime.value = time;
		dust.rotation.y = camera.position.x * -0.02;

		render();

		// ---- 自适应画质：前几秒太卡就降分辨率，再卡就关 bloom ----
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

	// 页面不可见时暂停，省电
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
		// 只渲染一张静止的成形雪花（多渲染几帧，让透射缓冲先准备好）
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
