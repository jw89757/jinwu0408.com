import * as THREE from 'three';

// 首页和 /lab/ 共用的"摄影棚"：背景画布 + 用来反射/折射的环境光。

export function background(pearl = false) {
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
	if (pearl) {
		// 带烟雾感的斜向光带：几条很宽、很淡、模糊的斜带
		g.save();
		g.filter = 'blur(40px)';
		g.translate(512, 512);
		g.rotate(-0.55);
		for (const [y, h, c] of [[-360, 90, 'rgba(96,52,100,0.3)'], [-140, 140, 'rgba(74,48,96,0.22)'], [120, 70, 'rgba(62,72,124,0.2)'], [330, 120, 'rgba(88,54,102,0.22)']] as const) {
			g.fillStyle = c;
			g.beginPath();
			g.ellipse(0, y, 900, h, 0, 0, Math.PI * 2);
			g.fill();
		}
		g.restore();
	}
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

export function studio(renderer: THREE.WebGLRenderer, pearl = false) {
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
	if (pearl) {
		panel(2.4, 14, [1, 0.78, 0.9], 6, [-8, -2, -6]); // 左后粉白轮廓光
		panel(12, 1.6, [1, 0.84, 0.94], 4, [2, -10, -4]); // 底后方粉白
		panel(6, 6, [0.9, 0.82, 1], 1.6, [6, 6, 9]); // 右上淡紫柔光
	}
	const pm = new THREE.PMREMGenerator(renderer);
	const tex = pm.fromScene(env, 0.05).texture;
	pm.dispose();
	return tex;
}
