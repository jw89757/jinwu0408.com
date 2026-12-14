import * as THREE from 'three';

// 冰的材质：基于 MeshPhysicalMaterial（PBR：透射、折射、清漆层），
// 再往着色器里注入三样东西：
//   1. 生长：按每块冰刃的时间表，把顶点从根部沿方向"推"出来
//   2. 霜面与微裂纹：用 3D 噪声调粗糙度和法线，让表面有抛光区和磨砂区
//   3. 轮廓光：菲涅尔边缘一点冷紫色，模拟背后的 rim light

const NOISE = /* glsl */ `
float sfHash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float sfNoise(vec3 x){
	vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
	return mix(mix(mix(sfHash(i+vec3(0,0,0)),sfHash(i+vec3(1,0,0)),f.x),
	               mix(sfHash(i+vec3(0,1,0)),sfHash(i+vec3(1,1,0)),f.x),f.y),
	           mix(mix(sfHash(i+vec3(0,0,1)),sfHash(i+vec3(1,0,1)),f.x),
	               mix(sfHash(i+vec3(0,1,1)),sfHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float sfFbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*sfNoise(p); p*=2.03; a*=0.5; } return s; }
`;

export interface IceUniforms {
	uGrow: { value: number };
	uTime: { value: number };
	uRim: { value: THREE.Color };
}

export function createIceMaterial(opts: { mobile: boolean }) {
	const uniforms: IceUniforms = {
		uGrow: { value: 0 },
		uTime: { value: 0 },
		uRim: { value: new THREE.Color('#9d8cff') },
	};

	const mat = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color('#eef0ff'),
		metalness: 0,
		// 参考那朵花的质感：半透明、自身柔和发光、边缘亮，而不是镜面反光。
		// 所以反射和高光都压得很低（不会再有一闪一闪的白点），亮度主要来自下面注入的柔光。
		roughness: 0.2,
		transmission: 1,
		thickness: 0.6,
		ior: 1.31,
		attenuationColor: new THREE.Color('#c9c2ff'),
		attenuationDistance: 2.5,
		specularIntensity: 0.35,
		specularColor: new THREE.Color('#ffffff'),
		envMapIntensity: 0.4,
		side: THREE.DoubleSide,
		transparent: false,
	});

	mat.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms);

		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				attribute vec3 aRoot;
				attribute vec3 aDir;
				attribute vec4 aSched;
				uniform float uGrow;
				uniform float uTime;
				varying vec3 vObj;
				varying float vFrost;
				varying float vGrowth;
				float sfEase(float t){ t = clamp(t,0.0,1.0); return t*t*t*(t*(t*6.0-15.0)+10.0); }`,
			)
			.replace(
				'#include <begin_vertex>',
				/* glsl */ `
				float p = clamp((uGrow - aSched.x) / max(aSched.y - aSched.x, 1e-4), 0.0, 1.0);
				// 尖端先往外伸，宽度和厚度慢半拍才长满：像晶体沿着生长前沿慢慢加厚
				float along = mix(aSched.z, 1.0, sfEase(p));
				float across = mix(aSched.z, 1.0, sfEase(p * 1.25 - 0.05)) * mix(0.3, 1.0, smoothstep(0.0, 0.6, p));
				across = max(across, aSched.z);
				vec3 local = position - aRoot;
				float a = dot(local, aDir);
				vec3 perp = local - a * aDir;
				vec3 perpXY = vec3(perp.xy, 0.0);
				vec3 grown = aRoot + aDir * a * along + perpXY * across + vec3(0.0, 0.0, perp.z * across);
				// 一点点呼吸般的起伏，让冰片不是死板的平面
				float rr = length(grown.xy);
				grown.z += sin(uTime * 0.6 + rr * 2.2) * 0.012 * rr;
				vec3 transformed = grown;
				vObj = position;
				vFrost = aSched.w;
				vGrowth = p;`,
			);

		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				uniform float uTime;
				uniform vec3 uRim;
				varying vec3 vObj;
				varying float vFrost;
				varying float vGrowth;
				${NOISE}`,
			)
			.replace(
				'#include <roughnessmap_fragment>',
				/* glsl */ `#include <roughnessmap_fragment>
				float fr = sfFbm(vObj * 3.2);
				float frostMask = smoothstep(0.5, 0.85, fr) * (0.25 + vFrost);
				// 刚长出来的生长前沿也带一点霜
				frostMask += (1.0 - smoothstep(0.6, 1.0, vGrowth)) * 0.35;
				roughnessFactor = mix(roughnessFactor, 0.55, clamp(frostMask, 0.0, 1.0));`,
			)
			.replace(
				'#include <normal_fragment_maps>',
				/* glsl */ `#include <normal_fragment_maps>
				{
					vec3 q = vObj * 9.0;
					float n0 = sfNoise(q);
					vec3 g = vec3(sfNoise(q + vec3(0.7,0.0,0.0)) - n0, sfNoise(q + vec3(0.0,0.7,0.0)) - n0, 0.0);
					// 细微的裂纹：噪声的"等高线"
					float crack = 1.0 - smoothstep(0.0, 0.035, abs(sfNoise(vObj * 5.0) - 0.5));
					normal = normalize(normal + g * 0.05 * (0.3 + vFrost) + crack * 0.03 * vec3(g.y, -g.x, 0.0));
				}`,
			)
			.replace(
				'#include <emissivemap_fragment>',
				/* glsl */ `#include <emissivemap_fragment>
				{
					// 像花瓣一样的透光：中心偏暖（桃色），向外过渡到淡蓝紫，边缘一圈柔亮的轮廓
					vec3 vdir = normalize(vViewPosition);
					float ndv = abs(dot(normal, vdir));
					float fres = pow(1.0 - ndv, 2.6);
					float r = length(vObj.xy) / 1.55;
					vec3 warm = vec3(1.0, 0.70, 0.52);
					vec3 cool = vec3(0.58, 0.64, 1.0);
					vec3 body = mix(warm, cool, smoothstep(0.02, 0.5, r));
					// 体内的"纤维"：沿半径方向拉长的噪声，像花瓣里的脉络
					vec2 dir2 = r > 1e-3 ? vObj.xy / (r * 1.55) : vec2(1.0, 0.0);
					float vein = sfFbm(vec3(dot(vObj.xy, vec2(-dir2.y, dir2.x)) * 22.0, r * 3.0, vObj.z * 4.0));
					float inner = (0.03 + 0.2 * exp(-r * 4.5)) * (0.5 + 0.9 * vein);
					// 生长前沿更亮一点，像光沿着冰晶往外流
					float front = (1.0 - smoothstep(0.55, 1.0, vGrowth)) * step(0.001, vGrowth) * 0.12;
					float crack = 1.0 - smoothstep(0.0, 0.02, abs(sfNoise(vObj * 5.0) - 0.5));
					totalEmissiveRadiance += body * (inner + front)
						+ mix(uRim, vec3(0.92, 0.94, 1.0), 0.55) * fres * 1.15
						+ vec3(0.9, 0.92, 1.0) * crack * 0.025;
				}`,
			);
	};
	mat.customProgramCacheKey = () => 'ice-v1';

	return { material: mat, uniforms };
}

/** 漂浮碎冰用的材质：同样是冰，但不需要生长 */
export function createShardMaterial() {
	return new THREE.MeshPhysicalMaterial({
		color: '#eef0ff',
		roughness: 0.15,
		transmission: 1,
		thickness: 0.3,
		ior: 1.31,
		attenuationColor: new THREE.Color('#c3bcff'),
		attenuationDistance: 1.2,
		clearcoat: 1,
		clearcoatRoughness: 0.1,
		envMapIntensity: 1.1,
	});
}
