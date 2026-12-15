import * as THREE from 'three';

// 冰的材质：MeshPhysicalMaterial（透射、折射 IOR 1.31、菲涅尔反射），平直着色让每个切面都清楚，
// 再往着色器里注入：
//   顶点：每块晶体按自己的时间表从根部长出，同时像花瓣一样从"折起"展开，长成后各自轻轻呼吸；
//         整片雪花上还有一道很慢的起伏波，让六根臂不同步地微动（不是整体刚体旋转）
//   片元：空间上变化的霜（更粗糙、透射更少）、细微裂纹、零星的小气泡
// 自发光几乎为零：亮度来自环境里的大块柔光板在切面上的反射和透过冰的折射，关掉 bloom 也成立。

const NOISE = /* glsl */ `
float iHash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 iHash3(vec3 p){ return vec3(iHash(p), iHash(p+vec3(17.1,3.7,9.2)), iHash(p+vec3(5.3,29.9,11.4))); }
float iNoise(vec3 x){
	vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
	return mix(mix(mix(iHash(i+vec3(0,0,0)),iHash(i+vec3(1,0,0)),f.x),
	               mix(iHash(i+vec3(0,1,0)),iHash(i+vec3(1,1,0)),f.x),f.y),
	           mix(mix(iHash(i+vec3(0,0,1)),iHash(i+vec3(1,0,1)),f.x),
	               mix(iHash(i+vec3(0,1,1)),iHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float iFbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*iNoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
`;

export interface IceUniforms {
	uGrow: { value: number };
	uTime: { value: number };
	uSway: { value: THREE.Vector2 };
	uAnimate: { value: number };
}

export function createIceMaterial(opts: { growth: boolean } = { growth: true }) {
	const uniforms: IceUniforms = {
		uGrow: { value: 1 },
		uTime: { value: 0 },
		uSway: { value: new THREE.Vector2() },
		uAnimate: { value: opts.growth ? 1 : 0 },
	};

	const mat = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color('#ffffff'),
		metalness: 0,
		roughness: 0.035,
		transmission: 1,
		thickness: 0.5,
		ior: 1.31,
		dispersion: 0.08,
		attenuationColor: new THREE.Color('#e3ebf6'),
		attenuationDistance: 2.6,
		specularIntensity: 1,
		specularColor: new THREE.Color('#ffffff'),
		envMapIntensity: 1,
		flatShading: true,
		side: THREE.DoubleSide,
	});

	mat.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				uniform float uGrow;
				uniform float uTime;
				uniform vec2 uSway;
				uniform float uAnimate;
				varying vec3 vRest;
				varying float vFrost;
				varying float vGrowth;
				#ifdef GROWTH
				attribute vec3 aRoot;
				attribute vec3 aDir;
				attribute vec4 aSched;
				attribute vec3 aMisc;
				float iEase(float t){ t = clamp(t,0.0,1.0); return t*t*t*(t*(t*6.0-15.0)+10.0); }
				vec3 iRot(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k, v)*s + k*dot(k, v)*(1.0-c); }
				#endif`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				vec3 transformed = vec3(position);
				vRest = position;
				vFrost = 0.3;
				vGrowth = 1.0;
				#ifdef GROWTH
				{
					float p = clamp((uGrow - aSched.x) / max(aSched.y - aSched.x, 1e-4), 0.0, 1.0);
					float eA = iEase(p);
					float eW = iEase(p * 1.25 - 0.1);
					float eU = iEase(p * 1.15 - 0.08);
					vec3 local = position - aRoot;
					vec3 g;
					if (aMisc.z > 0.0) {
						// 晶核：从一颗小种子慢慢长大
						g = local * mix(aMisc.z, 1.0, eA);
					} else {
						// 其他晶体：先往外伸，宽度和厚度慢半拍才长满
						float a = dot(local, aDir);
						vec3 perp = local - a * aDir;
						g = aDir * a * eA + perp * mix(0.12, 1.0, eW) * step(1e-4, p);
					}
					// 像花瓣一样展开：从向镜头折起的角度慢慢放平；长成后各自轻轻呼吸
					vec3 hinge = normalize(vec3(-aDir.y, aDir.x, 0.0) + 1e-5);
					float breath = uAnimate * aMisc.y * (0.045 * sin(uTime * 0.55 + aSched.w) + 0.02 * sin(uTime * 0.93 + aSched.w * 2.3));
					g = iRot(g, hinge, -(aSched.z * (1.0 - eU) + breath * eU));
					// 绕自身轴微微转动：展开过程中转正，之后极轻地摆动
					float twist = (1.0 - eU) * 0.45 * sin(aSched.w * 3.7) + uAnimate * aMisc.y * 0.03 * sin(uTime * 0.41 + aSched.w * 1.7);
					g = iRot(g, aDir, twist);
					transformed = aRoot + g;
					// 整片雪花上一道很慢的起伏波：六根臂相位不同，像在水里轻轻漂
					float rr = length(transformed.xy);
					float th = atan(transformed.y, transformed.x);
					transformed.z += uAnimate * rr * rr * (0.03 * sin(uTime * 0.42 + th) + 0.018 * sin(uTime * 0.29 - 2.0 * th + 1.3));
					// 鼠标带来的一点"惯性"形变
					transformed.z += dot(transformed.xy, uSway) * rr * 0.09;
					vFrost = aMisc.x;
					vGrowth = p;
				}
				#endif`,
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				uniform float uTime;
				varying vec3 vRest;
				varying float vFrost;
				varying float vGrowth;
				float gFrost;
				float gCrack;
				float gBubble;
				${NOISE}`,
			)
			.replace(
				'#include <clipping_planes_fragment>',
				/* glsl */ `#include <clipping_planes_fragment>
				{
					vec3 q = vRest;
					// 霜：大块的磨砂区域 + 每块晶体自己的霜量；刚长出的冰更毛糙
					float fb = iFbm(q * 3.4);
					// 霜只是薄薄的一层：只在噪声的高处出现，而且边缘是细碎的颗粒，不是成片的白
					float grain = iNoise(q * 70.0);
					float frost = smoothstep(0.56, 0.84, fb + (grain - 0.5) * 0.18) * (0.08 + 0.75 * vFrost);
					frost = max(frost, (1.0 - smoothstep(0.4, 1.0, vGrowth)) * 0.25);
					gFrost = clamp(frost, 0.0, 1.0);
					// 内部的细裂纹：噪声的等值线，只在一部分区域出现
					float cn = iNoise(q * vec3(11.0, 11.0, 6.0));
					gCrack = (1.0 - smoothstep(0.0, 0.025, abs(cn - 0.5))) * smoothstep(0.45, 0.65, iFbm(q * 1.7 + 4.0));
					// 零星的小气泡
					vec3 bq = q * 34.0;
					vec3 cell = floor(bq);
					vec3 c = iHash3(cell) * 0.6 + 0.2;
					float d = length(fract(bq) - c);
					float br = 0.05 + 0.08 * iHash(cell + 3.1);
					gBubble = step(0.86, iHash(cell + 7.7)) * (smoothstep(br + 0.04, br, d) - 0.6 * smoothstep(br * 0.6, 0.0, d));
				}`,
			)
			.replace(
				'#include <roughnessmap_fragment>',
				/* glsl */ `#include <roughnessmap_fragment>
				roughnessFactor = clamp(mix(roughnessFactor, 0.34, gFrost) + gCrack * 0.12, 0.025, 1.0);`,
			)
			.replace(
				'#include <normal_fragment_maps>',
				/* glsl */ `#include <normal_fragment_maps>
				{
					vec3 q = vRest * 55.0;
					vec3 j = vec3(iNoise(q), iNoise(q + 11.3), iNoise(q + 27.1)) - 0.5;
					normal = normalize(normal + j * (0.012 + gFrost * 0.12 + gCrack * 0.2));
				}`,
			)
			.replace('material.transmission = transmission;', 'material.transmission = transmission * (1.0 - gFrost * 0.4);')
			// 透过冰看到的不只是暗背景，还有身后环境里的柔光和轮廓灯：
			// 每个切面把光折射到不同方向，于是清冰里有亮有暗、看得出是透明的
			.replace(
				'material.transmissionAlpha = mix(',
				/* glsl */ `#ifdef ENVMAP_TYPE_PMREM
				{
					vec3 iR = refract(-v, n, 1.0 / material.ior);
					vec3 iT = textureLod(envMap, envMapRotation * iR, roughnessToMip(mix(0.06, 0.4, gFrost))).rgb * envMapIntensity;
					transmitted.rgb += iT * material.attenuationColor * 0.45;
				}
				#endif
				material.transmissionAlpha = mix(`,
			)
			.replace(
				'#include <emissivemap_fragment>',
				/* glsl */ `#include <emissivemap_fragment>
				{
					// 只有一点点：霜面里散射的冷光、裂纹和气泡接住的光
					totalEmissiveRadiance += vec3(0.8, 0.84, 0.92) * gFrost * 0.02;
					totalEmissiveRadiance += vec3(0.88, 0.91, 1.0) * (gCrack * 0.025 + max(gBubble, 0.0) * 0.04);
				}`,
			);
	};
	if (opts.growth) mat.defines = { ...mat.defines, GROWTH: '' };
	mat.customProgramCacheKey = () => (opts.growth ? 'ice-sculpt-g' : 'ice-sculpt');

	return { material: mat, uniforms };
}
