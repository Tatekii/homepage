import * as THREE from "three"
import { Reflector } from "three/examples/jsm/objects/Reflector.js"
import type { LightingMode, Vec3 } from "./CommandStage"

export function polishedFloor() {
	const floor = new Reflector(new THREE.PlaneGeometry(20, 25), {
		textureWidth: 768, textureHeight: 480, multisample: 0,
		shader: {
			uniforms: { color: { value: null }, textureMatrix: { value: null }, tDiffuse: { value: null } },
			vertexShader: `
				uniform mat4 textureMatrix;
				varying vec4 reflection;
				varying vec2 p;
				void main(){
					p=(modelMatrix*vec4(position,1.)).xz;
					reflection=textureMatrix*vec4(position,1.);
					gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
				}`,
			fragmentShader: `
				varying vec4 reflection;
				varying vec2 p;
				uniform sampler2D tDiffuse;
				uniform float light;
				float hash(vec2 p){ return fract(52.982*fract(dot(p,vec2(.06711,.005837)))); }
				void main(){
					vec2 uv=reflection.xy/reflection.w;
					vec2 tile=p/1.24;
					vec2 seam=abs(fract(tile+0.5)-0.5)/max(fwidth(tile),vec2(.001));
					float edge=smoothstep(.08,.82,min(seam.x,seam.y));
					float dust=hash(gl_FragCoord.xy);
					float grain=hash(floor(p*vec2(75.,122.)));
					float rough=.002+.007*hash(floor(tile));
					float polish=hash(floor(p*vec2(6.,49.)));
					uv.y+=(polish-.5)*.002;
					vec3 r=vec3(0.);
					for(int i=0;i<8;i++){
						float a=2.39996*float(i)+dust*6.28;
						r+=texture2D(tDiffuse,uv+vec2(cos(a),2.1*sin(a))*rough*sqrt(float(i))).rgb;
					}
					float red=exp(-.047*dot(p-vec2(0.,-4.),p-vec2(0.,-4.)));
					float arc=abs(p.x);
					float contacts=1.-.96*exp(-dot(p-vec2(0.,8.05),p-vec2(0.,8.05))*2.);
					vec2 desk=vec2(arc-3.49,min(abs(p.y-6.31),abs(p.y-2.42)));
					contacts*=1.-.86*exp(-dot(desk,desk*vec2(.53,1.62)));
					vec3 base=vec3(.025,.028,.039)*light*(.76+grain*.25+.22*hash(floor(tile)));
					base+=red*vec3(.049,.001,.002);
					float stripe=step(1.88,arc)*step(arc,1.92)+.6*step(1.825,arc)*step(arc,1.839);
					vec3 col=(base+r*(.038+.009*polish))*contacts*mix(.31,1.,edge);
					if(arc>1.96 && arc<6.71) {
						float border=step(.032,abs(abs(arc-4.34)-2.22));
						float weave=.73+.39*grain+.07*polish;
						col=vec3(.083,.008,.013)*light*weave*contacts+r*.004;
						col+=vec3(.056,.024,.004)*(1.-border)*contacts;
					}
					col+=stripe*vec3(.23,.14,.059);
					gl_FragColor=vec4(col,1.);
					#include <colorspace_fragment>
				}`,
		},
	})
	floor.getRenderTarget().texture.type = THREE.UnsignedByteType
	floor.rotation.x = -Math.PI / 2
	floor.position.z = 0.6
	floor.name = "floor"
	return floor
}

function flare() {
	const canvas = document.createElement("canvas")
	canvas.width = canvas.height = 192
	const ctx = canvas.getContext("2d")!
	const wash = ctx.createRadialGradient(96, 96, 0, 96, 96, 96)
	for (const [n, alpha] of [1, 0.7, 0.32, 0.11, 0.04, 0].entries()) wash.addColorStop(n / 5, "rgba(255,255,255," + alpha + ")")
	ctx.fillStyle = wash
	ctx.fillRect(0, 0, 192, 192)
	return new THREE.CanvasTexture(canvas)
}

export class BureauLighting {
	private readonly ambient = new THREE.HemisphereLight(0xb9cdef, 0x62584d, 0.26)
	private readonly fixtures: THREE.PointLight[] = []
	private readonly key = new THREE.SpotLight(0xc9ddff, 58, 26, 0.86, 0.74, 1.65)
	private readonly mist = flare()
	private readonly field = new THREE.PointLight(0xff0a0b, 43, 14.4, 1.36)
	private readonly core = new THREE.SpriteMaterial({ map: this.mist, color: 0xff0805,
		blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
	readonly floorLight = new THREE.Uniform(1)
	mode: LightingMode = "normal"

	constructor(scene: THREE.Scene) {
		const point = (p: Vec3, color: number, power: number, reach: number, adjustable = false) => {
			const light = new THREE.PointLight(color, power, reach, 1.65)
			light.position.set(...p)
			if (adjustable) {
				light.userData.nominal = power
				this.fixtures.push(light)
			}
			scene.add(light)
		}
		this.key.position.set(-1.88, 9.25, 5.9)
		this.key.target.position.set(0, 0, 1.5)
		this.key.castShadow = true
		this.key.shadow.mapSize.set(1536, 1536)
		this.key.shadow.normalBias = 0.017
		this.key.shadow.bias = -0.00018
		this.key.name = "key-light"
		this.ambient.name = "ambient-light"
		this.field.position.set(0.1, 6.87, -10.8)
		this.field.name = "resonance"
		scene.add(this.key, this.key.target, this.ambient, this.field)
		point([0, 4.76, -18.3], 0xff0513, 61, 11.1)
		point([0, 2.43, -9.9], 0xff1412, 14, 8.8)
		point([0.58, 2.73, 9.66], 0xffe1bd, 8.7, 4.8, true)
		point([0, 3.65, 11.86], 0xffdfb3, 9, 6, true)
		for (const s of [-1, 1]) {
			point([s * 5.11, 4.72, 1.16], 0xc1d9ff, 10.2, 9.72, true)
			point([s * 4.79, 2.98, -0.65], 0xffdeb0, 3.1, 2.85, true)
			for (const z of [6.31, 2.42]) point([s * 3.43 - 0.948, 1.153, z + 0.08], 0xffda9a, 1.81, 2.4, true)
		}
		for (const [z, w, h, y] of [[-21, 20, 18, 4.2], [-13.8, 14, 8, 2.8], [-11.5, 15, 11, 6.48], [-9.58, 13, 6, 6.67]]) {
			const glow = new THREE.Sprite(this.core)
			glow.position.set(0, y, z)
			glow.scale.set(w, h, 1)
			scene.add(glow)
		}
	}

	setMode(mode: LightingMode) {
		this.mode = mode
		const gain = mode === "normal" ? 1 : mode === "dim" ? 0.37 : 2.87
		this.floorLight.value = gain
		this.key.intensity = 58 * gain
		this.ambient.intensity = 0.26 * gain
		this.field.intensity = mode === "work" ? 19 : 43
		for (const lamp of this.fixtures) lamp.intensity = lamp.userData.nominal * gain
	}

	pulse(busy: boolean, error: boolean, t: number) {
		const gain = error ? 1.48 : busy ? 1.2 + Math.sin(t * 5.5) * 0.17 : 1
		this.core.opacity = gain * (this.mode === "work" ? 0.12 : 0.235)
	}

	dispose() {
		this.key.shadow.dispose()
		this.mist.dispose()
	}
}
