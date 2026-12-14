import * as THREE from 'three';

// "花瓣冰"材质：参考那段花朵绽放视频的质感——
//   · 整体半透明，暗部几乎看得穿
//   · 边缘是一圈细细的柔光（菲涅尔）
//   · 从中心向外的细脉纹，靠近中心偏暖（淡桃色），往外渐变成冷蓝紫
//   · 没有镜面高光的"闪"，光是从冰里面透出来的
// 用加色混合（additive），层叠的地方自然更亮，像花心一样。

const NOISE = /* glsl */ `
float pHash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float pNoise(vec3 x){
	vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
	return mix(mix(mix(pHash(i+vec3(0,0,0)),pHash(i+vec3(1,0,0)),f.x),
	               mix(pHash(i+vec3(0,1,0)),pHash(i+vec3(1,1,0)),f.x),f.y),
	           mix(mix(pHash(i+vec3(0,0,1)),pHash(i+vec3(1,0,1)),f.x),
	               mix(pHash(i+vec3(0,1,1)),pHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`;

export function createPetalIceMaterial(R: number) {
	const uniforms = {
		uGrow: { value: 0 },
		uTime: { value: 0 },
		uR: { value: R },
		uBright: { value: 1 },
		uWarm: { value: new THREE.Color('#f5bf9f') },
		uMid: { value: new THREE.Color('#9d9be0') },
		uCool: { value: new THREE.Color('#7fa4e0') },
		uEdge: { value: new THREE.Color('#eef0ff') },
	};

	const mat = new THREE.ShaderMaterial({
		uniforms,
		transparent: true,
		depthWrite: false,
		depthTest: true,
		side: THREE.DoubleSide,
		blending: THREE.AdditiveBlending,
		vertexShader: /* glsl */ `
			attribute vec3 aRoot;
			attribute vec3 aDir;
			attribute vec4 aSched;
			uniform float uGrow;
			uniform float uTime;
			varying vec3 vN;
			varying vec3 vV;
			varying vec3 vObj;
			varying float vAcross;
			varying float vAlong;
			varying float vGrowth;
			float pEase(float t){ t = clamp(t,0.0,1.0); return t*t*t*(t*(t*6.0-15.0)+10.0); }
			void main(){
				float p = clamp((uGrow - aSched.x) / max(aSched.y - aSched.x, 1e-4), 0.0, 1.0);
				float along = mix(aSched.z, 1.0, pEase(p));
				float across = mix(aSched.z, 1.0, pEase(p * 1.25 - 0.05)) * mix(0.3, 1.0, smoothstep(0.0, 0.6, p));
				across = max(across, aSched.z);
				vec3 local = position - aRoot;
				float a = dot(local, aDir);
				vec3 perp = local - a * aDir;
				vec3 grown = aRoot + aDir * a * along + vec3(perp.xy, 0.0) * across + vec3(0.0, 0.0, perp.z * across);
				float rr = length(grown.xy);
				grown.z += sin(uTime * 0.6 + rr * 2.2) * 0.012 * rr;
				vObj = grown;
				vAcross = length(perp.xy) * across;
				vAlong = a * along;
				vGrowth = p;
				vec4 mv;
				#ifdef USE_INSTANCING
					mv = modelViewMatrix * instanceMatrix * vec4(grown, 1.0);
					vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
				#else
					mv = modelViewMatrix * vec4(grown, 1.0);
					vN = normalize(normalMatrix * normal);
				#endif
				vV = -mv.xyz;
				gl_Position = projectionMatrix * mv;
			}`,
		fragmentShader: /* glsl */ `
			uniform float uTime;
			uniform float uR;
			uniform float uBright;
			uniform vec3 uWarm, uMid, uCool, uEdge;
			varying vec3 vN;
			varying vec3 vV;
			varying vec3 vObj;
			varying float vAcross;
			varying float vAlong;
			varying float vGrowth;
			${NOISE}
			void main(){
				vec3 n = normalize(vN);
				vec3 v = normalize(vV);
				float facing = abs(dot(n, v));
				// 边缘柔光：越侧着看越亮，像花瓣的轮廓线
				float rim = pow(1.0 - facing, 2.6);

				float rad = clamp(length(vObj.xy) / uR, 0.0, 1.2);
				// 颜色：中心暖，向外冷
				vec3 body = mix(uWarm, uMid, smoothstep(0.05, 0.45, rad));
				body = mix(body, uCool, smoothstep(0.5, 1.05, rad));

				// 脉纹：沿着每根枝的方向的细线，靠近根部更明显
				float jitter = pNoise(vObj * 6.0) * 2.0;
				float vein = pow(0.5 + 0.5 * cos(vAcross * 260.0 + jitter), 18.0);
				vein *= 0.35 + 0.65 * (1.0 - smoothstep(0.0, 0.9, rad));
				// 从中心放射出来的长脉纹（像花瓣从花心长出的纹理）
				float ang = atan(vObj.y, vObj.x);
				float ray = pow(0.5 + 0.5 * cos(ang * 90.0 + pNoise(vObj * 3.0) * 4.0), 30.0) * (1.0 - smoothstep(0.1, 0.75, rad));

				// 内部的柔和明暗，不是硬高光：一点点"雾"在冰里流动
				float mist = pNoise(vObj * 2.2 + vec3(0.0, 0.0, uTime * 0.05));

				float bodyAmt = 0.018 + 0.035 * mist;
				vec3 col = body * bodyAmt;
				col += mix(uWarm, uEdge, smoothstep(0.0, 0.6, rad)) * vein * 0.16;
				col += uWarm * ray * 0.22;
				col += mix(uEdge, uCool, 0.25) * rim * 0.5;
				// 正在生长的前沿稍微亮一点，像晶体在结出新的冰
				col += uEdge * (1.0 - smoothstep(0.55, 1.0, vGrowth)) * step(0.001, vGrowth) * 0.08;

				gl_FragColor = vec4(col * uBright, 1.0);
			}`,
	});
	return { material: mat, uniforms };
}
