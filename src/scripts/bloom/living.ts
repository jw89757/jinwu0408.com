// 让首页那张冰莲图"活"起来：一个全屏 WebGL2 着色器，直接在原图上做动效，画面始终是那张图。
//   - 开场：花从中心由小、暗、略带旋转慢慢展开到原样（约 3.5 秒）
//   - 冰羽像在水里一样轻轻摆，花瓣缓慢起伏
//   - 一道柔光从花上斜着扫过，叶脉高光细碎闪烁，中心水晶微微发亮
//   - 鼠标移动/往下滚动时，按深度图做一点视差，花和背景前后错开
// 分层信息在 /hero/frozen-bloom-layers.webp：R = 花瓣区域，G = 冰羽区域，B = 深度（都已经模糊过，变形才不会撕裂）。

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D tImg;
uniform sampler2D tLay;
uniform vec4 uFit;    // 图片 uv = zw + vUv * xy（等同于 object-fit: cover）
uniform vec2 uC;      // 花中心（图片 uv，y 向上）
uniform vec2 uCr;     // 水晶中心
uniform float uA;     // 图片宽高比
uniform float uT;     // 时间（秒）
uniform float uIntro; // 开场进度 0..1
uniform vec2 uPar;    // 视差 -1..1
in vec2 vUv;
out vec4 o;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 toA(vec2 uv) { return vec2((uv.x - uC.x) * uA, uv.y - uC.y); }
vec2 fromA(vec2 d) { return vec2(d.x / uA + uC.x, d.y + uC.y); }

void main() {
	vec2 uv = uFit.zw + vUv * uFit.xy;
	vec3 L = texture(tLay, uv).rgb;
	float region = clamp(L.b * 1.5, 0.0, 1.0); // 花所在的大致范围（很平滑）
	vec2 d = toA(uv);
	float r = length(d);
	float ang = atan(d.y, d.x);
	float e = 1.0 - pow(1.0 - uIntro, 3.0);

	// 开场：花的区域从更远处取样（看起来更小），同时带一点旋转，像慢慢打开
	float scale = mix(1.0, mix(1.6, 1.0, e), region);
	float rot = (1.0 - e) * 0.35 * region;
	// 花瓣呼吸
	scale *= 1.0 - 0.016 * sin(uT * 0.7) * L.r;
	// 冰羽摆动：越往外摆得越多
	rot += L.g * smoothstep(0.06, 0.4, r) * 0.014 * sin(uT * 0.9 + r * 10.0 + ang * 3.0);
	float c = cos(rot), s = sin(rot);
	d = mat2(c, -s, s, c) * d * scale;
	vec2 suv = fromA(d) + uPar * (L.b - 0.35) * vec2(0.018, 0.012);
	vec3 col = texture(tImg, suv).rgb;

	float lum = dot(col, vec3(0.299, 0.587, 0.114));
	float fl = smoothstep(0.16, 0.45, lum) * region; // 花本身（亮的部分）

	// 开场时花由暗到亮、由中心向外显现
	float reveal = smoothstep(mix(0.0, 0.9, e), mix(0.0, 0.9, e) - 0.25, r);
	float k = mix(1.0, reveal * smoothstep(0.0, 0.7, uIntro), region);
	col = mix(min(col, vec3(0.06, 0.048, 0.085)), col, k); // 亮的部分先压到和背景一样暗

	// 一道斜着扫过的柔光
	float pos = mod(uT * 0.085 + 0.6, 2.4) - 1.0;
	float band = exp(-pow((dot(toA(uv), normalize(vec2(0.8, 0.6))) - pos) / 0.06, 2.0));
	col += col * band * fl * 0.5;

	// 叶脉、瓣缘上细碎的闪光
	vec2 cell = floor(suv * vec2(520.0, 292.0));
	float h = hash(cell);
	float tw = pow(max(0.0, sin(uT * (0.8 + h * 1.8) + h * 6.283)), 40.0) * step(0.6, h);
	col += vec3(1.0, 0.95, 1.0) * tw * smoothstep(0.62, 0.9, lum) * fl * 0.45;

	// 中心水晶微微发亮，整朵花有很轻的明暗起伏
	float dc = length(toA(suv) - toA(uCr));
	col += col * (0.25 + 0.25 * sin(uT * 1.3)) * smoothstep(0.07, 0.0, dc) * fl * e;
	col *= 1.0 + 0.07 * sin(uT * 0.5) * fl;

	// 取景超出图片上下边缘的地方，淡出到背景色
	float inside = smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.7, uv.y);
	col = mix(vec3(0.03, 0.024, 0.045), col, inside);
	o = vec4(col, 1.0);
}`;

export interface LivingOpts {
	canvas: HTMLCanvasElement;
	image: string;
	layers: string;
	/** 构图：花放在画面的哪里（和 CSS object-position 一样的意思） */
	position: () => { x: number; y: number; width?: number };
	/** 固定在某个时间（测试截图用） */
	freezeAt?: number | null;
	onReady?: () => void;
}

const IMG_ASPECT = 1672 / 941;
const CENTER = [1055 / 1672, 1 - 420 / 941];
const CRYSTAL = [1060 / 1672, 1 - 372 / 941];

function load(src: string) {
	return new Promise<HTMLImageElement>((res, rej) => {
		const im = new Image();
		im.decoding = 'async';
		im.onload = () => res(im);
		im.onerror = rej;
		im.src = src;
	});
}

export async function startLiving({ canvas, image, layers, position, freezeAt = null, onReady }: LivingOpts) {
	const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' });
	if (!gl) throw new Error('no webgl2');
	const [img, lay] = await Promise.all([load(image), load(layers)]);

	const sh = (type: number, src: string) => {
		const s = gl.createShader(type)!;
		gl.shaderSource(s, src);
		gl.compileShader(s);
		if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
		return s;
	};
	const prog = gl.createProgram()!;
	gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
	gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
	gl.linkProgram(prog);
	if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
	gl.useProgram(prog);

	const buf = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, buf);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
	const loc = gl.getAttribLocation(prog, 'aPos');
	gl.enableVertexAttribArray(loc);
	gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

	const tex = (unit: number, im: HTMLImageElement, srgbMips: boolean) => {
		const t = gl.createTexture();
		gl.activeTexture(gl.TEXTURE0 + unit);
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
		gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		if (srgbMips) {
			gl.generateMipmap(gl.TEXTURE_2D);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
		} else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
	};
	tex(0, img, true);
	tex(1, lay, false);
	const U = (n: string) => gl.getUniformLocation(prog, n);
	gl.uniform1i(U('tImg'), 0);
	gl.uniform1i(U('tLay'), 1);
	gl.uniform2f(U('uC'), CENTER[0], CENTER[1]);
	gl.uniform2f(U('uCr'), CRYSTAL[0], CRYSTAL[1]);
	gl.uniform1f(U('uA'), IMG_ASPECT);
	const uFit = U('uFit'), uT = U('uT'), uIntro = U('uIntro'), uPar = U('uPar');

	function resize() {
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const w = canvas.clientWidth, h = canvas.clientHeight;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		gl!.viewport(0, 0, canvas.width, canvas.height);
		// object-fit: cover + object-position
		const a = w / h;
		const p = position();
		let sx = 1, sy = 1;
		if (p.width) {
			// 窄屏：按"花占画面多宽"来取景，图片上下不够的地方淡出成背景色
			sx = p.width;
			sy = (sx * IMG_ASPECT) / a;
			gl!.uniform4f(uFit, sx, sy, CENTER[0] - sx / 2, CENTER[1] - sy * 0.42);
			return;
		}
		if (a > IMG_ASPECT) sy = IMG_ASPECT / a;
		else sx = a / IMG_ASPECT;
		gl!.uniform4f(uFit, sx, sy, (1 - sx) * p.x, (1 - sy) * (1 - p.y));
	}
	resize();
	window.addEventListener('resize', resize);

	// 视差：鼠标位置 + 往下滚动的距离，平滑跟随
	const par = { x: 0, y: 0, tx: 0, ty: 0 };
	window.addEventListener('mousemove', (e) => {
		par.tx = (e.clientX / window.innerWidth - 0.5) * 2;
		par.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
	}, { passive: true });

	let visible = true;
	new IntersectionObserver(([en]) => (visible = en.isIntersecting)).observe(canvas);
	const t0 = performance.now();
	let first = true;
	let manual: number | null = null;
	// 测试用：在 ?lv_t= 模式下可以从外面指定时间重画一帧（用来录屏）
	if (freezeAt != null) (window as any).__lvAt = (tt: number) => ((manual = tt), frame(0));
	function frame(now: number) {
		const t = manual ?? freezeAt ?? (now - t0) / 1000;
		if (visible || first) {
			const scroll = Math.min(window.scrollY / window.innerHeight, 1);
			par.x += (par.tx - par.x) * 0.05;
			par.y += (par.ty - par.y) * 0.05;
			gl!.uniform1f(uT, t + 20); // 从光带不在花上的时刻开始
			gl!.uniform1f(uIntro, Math.min(1, Math.max(0, (t - 0.2) / 3.6)));
			gl!.uniform2f(uPar, par.x, par.y - scroll * 1.5);
			gl!.drawArrays(gl!.TRIANGLES, 0, 3);
			if (first) {
				first = false;
				onReady?.();
			}
		}
		if (freezeAt == null) requestAnimationFrame(frame);
	}
	requestAnimationFrame(frame);
}
