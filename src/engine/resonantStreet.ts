import * as THREE from "three"
import { Reflector } from "three/examples/jsm/objects/Reflector.js"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import type { LightingMode } from "./CommandStage"
import { BureauFilm } from "./bureauFilm"
import { BureauTerminals } from "./bureauTerminals"
import { finishes } from "./bureauMaterials"
import { buildTrees } from "./resonantTrees"
import { buildCity } from "./resonantCity"
import { buildCrossing, buildPost, taxi } from "./resonantProps"
import { FieldCrew } from "./resonantCrew"

// Reflections are in street coordinates so the wet patches stay fixed while orbiting.
function asphalt() {
	const street = new Reflector(new THREE.PlaneGeometry(168, 174), {
		textureWidth: 768, textureHeight: 448, multisample: 0,
		shader: {
			uniforms: { color: { value: null }, textureMatrix: { value: null }, tDiffuse: { value: null } },
			vertexShader: `
				uniform mat4 textureMatrix;
				varying vec4 mirror;
				varying vec2 p;
				void main() {
					mirror=textureMatrix*vec4(position,1.);
					p=(modelMatrix*vec4(position,1.)).xz;
					gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
				}`,
			fragmentShader: `
				varying vec4 mirror;
				varying vec2 p;
				uniform sampler2D tDiffuse;
				float rnd(vec2 uv) { return fract(52.982*fract(dot(uv,vec2(.06711,.005837)))); }
				float noise(vec2 uv){
					vec2 i=floor(uv), f=smoothstep(0.,1.,fract(uv));
					return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);
				}
				void main(){
					float grit=rnd(floor(p*145.));
					float aggregate=noise(p*32.)*.62+.38*noise(p*6.5);
					float wet=smoothstep(.22,.77,noise(p*.43)*.64+.24*noise(p*2.1)+.12*grit);
					vec2 uv=mirror.xy/mirror.w + vec2(aggregate-.5,grit-.5)*vec2(.0015,.006);
					float tracks=1.-smoothstep(.04,.35,abs(abs(mod(p.x+2.,4.)-2.)-.83+noise(p*.37)*.19));
					wet*=1.-tracks*.38;
					vec3 reflected=vec3(0.);
					for(int i=0;i<5;i++) {
						float a=2.4*float(i)+grit*6.28;
						reflected+=texture2D(tDiffuse,uv+vec2(.4*cos(a),sin(a))*(.019-.017*wet)*sqrt(float(i))).rgb;
					}
					float x=abs(p.x), z=abs(p.y+20.);
					float paint=step(x,7.75)*step(7.8,z)*step(z,10.6)*step(.41,fract((p.x+.28)*.98));
					paint+=step(abs(x-4.),.068)*step(.58,fract(p.y*.17))*step(11.,z);
					float doubleLine=step(abs(x-.156),.055)*step(11.,z);
					float cracks=abs(sin(x*2.4+noise(p*1.33)*1.4+aggregate*.66));
					float worn=smoothstep(.05,.28,aggregate-.28*noise(p*4.));
					paint*=worn;
					doubleLine*=worn;
					float ao=1.-.94*exp(-dot((p-vec2(-5,.43))*vec2(.28,.29),(p-vec2(-5,.43))*vec2(.28,.29)));
					vec2 car=(p-vec2(4.77,2.38))*vec2(.93,.47);
					ao*=1.-.97*exp(-dot(car,car));
					float stripe=1.-.2*step(.89,fract(p.y*.21+noise(p*3.)*.09));
					vec3 base=vec3(.039,.034,.04)+vec3(.26,.23,.19)*paint+vec3(.61,.32,.023)*doubleLine;
					base*=mix(.6,1.,smoothstep(.01,.047,cracks));
					base*=1.-tracks*.17;
					vec3 color=(base*stripe*(.41+.51*grit+.38*aggregate)+reflected*(.015+.083*wet))*ao;
					gl_FragColor=vec4(mix(color,vec3(.65,.48,.31),smoothstep(28.,155.,length(cameraPosition.xz-p))),1.);
					#include <colorspace_fragment>
				}`
		}
	})
	street.getRenderTarget().texture.type = THREE.UnsignedByteType
	street.rotation.x = -Math.PI / 2
	street.position.z = 21
	street.name = "asphalt"
	return street
}

class StreetLight {
	mode: LightingMode = "normal"
	readonly sun = new THREE.DirectionalLight(0xffcb8a, 3.45)
	readonly sky = new THREE.HemisphereLight(0xddeafd, 0x868077, 1.27)

	constructor(scene: THREE.Scene) {
		this.sun.name = "key-light"
		this.sky.name = "ambient-light"
		this.sun.position.set(-16, 42, -58)
		this.sun.castShadow = true
		this.sun.shadow.mapSize.set(1536, 1536)
		this.sun.shadow.normalBias = 0.05
		Object.assign(this.sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 0.2, far: 130 })
		this.sun.shadow.camera.updateProjectionMatrix()
		const work = new THREE.PointLight(0xffdfad, 9, 6, 1.7)
		work.position.set(-4.43, 2.63, 2.67)
		// Grazing light from the breach reaches both sides of the avenue.
		const beam = new THREE.PointLight(0xffbc72, 455, 57, 1.6)
		beam.position.set(2, 11, -38)
		scene.add(this.sun, this.sky, work, beam)
	}

	setMode(mode: LightingMode) {
		this.mode = mode
		const gain = mode === "work" ? 1.7 : mode === "dim" ? 0.31 : 1
		this.sun.intensity = 3.45 * gain
		this.sky.intensity = 1.27 * gain
	}
}

// Cloud cover continues behind gaps in the inverted blocks and the rear street.
function buildSky() {
	const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 18), new THREE.ShaderMaterial({
		side: THREE.BackSide, depthWrite: false,
		vertexShader: `
			varying vec3 direction;
			void main() {
				direction=position;
				gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
			}`,
		fragmentShader: `
			varying vec3 direction;
			float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
			float noise(vec2 p){
				vec2 i=floor(p), f=smoothstep(0.,1.,fract(p));
				return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
			}
			void main(){
				vec3 ray=normalize(direction);
				vec2 p=ray.xz/max(.08,ray.y)*3.;
				float bank=noise(p)*.54+noise(p*3.1)*.31+noise(p*9.)*.15;
				vec3 clouds=mix(vec3(.066,.079,.088),vec3(.39,.33,.24),bank);
				vec3 haze=mix(vec3(.49,.347,.209), clouds, smoothstep(.03,.6,ray.y));
				gl_FragColor=vec4(haze,1.);
				#include <colorspace_fragment>
			}`,
	}))
	sky.name = "cloud-cover"
	sky.renderOrder = 10
	return sky
}

function buildSignal() {
	const field = new THREE.Mesh(new THREE.PlaneGeometry(112, 122), new THREE.ShaderMaterial({
		uniforms: { time: { value: 0 }, load: { value: 0 }, color: { value: new THREE.Color(0xffb43d) } },
		transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
		vertexShader: `
			varying vec2 p;
			void main(){
				p=position.xy;
				gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
			}`,
		fragmentShader: `
			varying vec2 p;
			uniform float load, time;
			uniform vec3 color;
			void main(){
				float a=atan(p.x,p.y);
				float d=length(p);
				float falloff=1.-smoothstep(33.,55.,d);
				// A shaft of broken light. Its outer arc follows the live event queue.
				float ripple=.09*sin(a*11.+time)+.04*sin(a*37.-time*2.);
				float arc=abs(d-10.+ripple);
				float edge=exp(-arc*2.)*(.53+.27*sin(a*3.-time*.47));
				float progress=step(fract(a/6.28318+1.),load);
				edge+=progress*exp(-abs(arc-.69)*4.)*.7;
				float shift=.13*sin(p.y*.37-time)+.06*sin(p.y*1.13+time*.5);
				float width=.53+.018*abs(p.y);
				float gap=abs(p.x+shift);
				float band=exp(-gap/width)*1.24+.51*exp(-gap*.18);
				float veins=.65+.35*sin(13.*p.x+shift*3.+sin(22.*p.x+time));
				float ray=exp(-gap*.08)*veins;
				float g=falloff*(band+edge+.17*ray+.19*exp(-d*.052));
				gl_FragColor=vec4(mix(color,vec3(1.,.97,.77),smoothstep(.4,1.3,g)),min(.98,g*.78));
				#include <colorspace_fragment>
			}`,
	}))
	field.name = "signal"
	field.position.set(1, 30, -95)
	return field
}

// Six rows retain the latest events. Each column corresponds to one phase
// of a tool call. During startup the whole bank acts as a progress meter.
export function updateRack(channels: THREE.InstancedMesh, snap: TraceSnapshot) {
	const phases = ["intake", "reason", "act", "observe", "final"]
	const color = new THREE.Color()
	const { model, armed } = snap.gate
	const loaded = channels.count * (model.progress ?? 0) / 100
	for (let i = 0; i < channels.count; i++) {
		const event = snap.events.at(-1 - Math.floor(i / phases.length))
		let tint = 0x342b20
		if (!armed) {
			if (model.phase === "error" || snap.gate.sandbox === "error") tint = 0xf33112
			else if (i < loaded) tint = 0xffb34e
		} else if (event?.phase === phases[i % phases.length]) {
			tint = event.isError || event.status === "error" ? 0xff2718 : event.status === "running" ? 0xffa41d : 0x9ee079
		}
		channels.setColorAt(i, color.setHex(tint))
	}
	channels.instanceColor!.needsUpdate = true
}

export class ResonantStreet {
	readonly scene = new THREE.Scene()
	readonly film = new BureauFilm(true)
	readonly terminals = new BureauTerminals()
	readonly holograms = this.terminals.screens
	readonly lighting = new StreetLight(this.scene)
	readonly crew: FieldCrew
	readonly lift = null
	private readonly channels: THREE.InstancedMesh
	private readonly ground = asphalt()
	private readonly signal = buildSignal()
	private readonly debris = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.57), new THREE.MeshPhongMaterial({ flatShading: true }), 430)
	private readonly shard = new THREE.Object3D()
	private readonly paths: { radius: number, phase: number, depth: number, size: number }[] = []
	private drift = 0
	private busy = false
	private fault = false
	private last = 0
	private time = 0

	constructor() {
		const paint = finishes(), city = buildCity()
		city.name = "skyline"
		const scene = this.scene
		scene.userData.extent = 300
		scene.fog = new THREE.FogExp2(0xd6ad79, 0.0049)
		scene.background = new THREE.Color(0xdfbd8a)
		const post = buildPost(paint)
		this.channels = post.channels
		scene.add(buildSky(), this.ground, this.signal, city, buildCrossing(paint), post.group, buildTrees(paint))
		const cab = taxi(paint)
		for (const [i, [x, z, yaw]] of [[4.77,2.38,-0.27],[-5.8,-8,0.13],[5.74,-33,2.65],[-3.93,-43,-0.31],[3,26,3.16]].entries()) {
			const car = i ? cab.clone() : cab
			car.name = i ? "cab-" + (i+1) : "cab"
			car.position.set(x, 0, z)
			car.rotation.y = yaw
			scene.add(car)
		}
		for (const [i, { desk }] of this.terminals.desks.entries()) {
			desk.position.set(i % 2 ? -3.64 : -6.33, 0, i < 2 ? 2.28 : -0.83)
			desk.name = ["dispatch", "relay", "field-log", "radio"][i]
			scene.add(desk)
		}
		this.crew = new FieldCrew(scene, paint, this.terminals.desks[0].desk, this.terminals.desks[3].desk)
		const random = THREE.MathUtils.seededRandom
		random(7208)
		for (let i = 0; i < this.debris.count; i++) {
			const size = i % 17 ? .045 + .24 * random() : .56 + .94 * random()
			this.paths.push({ radius: 2 + 7.4 * random(), phase: random() * 2 * Math.PI, depth: random() * 48 - 24, size })
			this.debris.setColorAt(i, new THREE.Color(i % 9 ? i % 4 ? 0x4f4238 : 0x8b7e69 : 0xffdc92))
		}
		this.debris.name = "debris"
		this.debris.position.set(0, 18, -48)
		this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
		this.debris.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 31)
		this.tumble(0)
		scene.add(this.debris)
	}

	private tumble(dt: number) {
		this.drift += dt * (this.busy ? .64 : .17)
		const shard = this.shard
		for (let i = 0; i < this.paths.length; i++) {
			const { radius, phase, depth, size } = this.paths[i]
			const a = phase + this.drift * (1.3 - radius * .09)
			const spin = phase + this.drift * (3 - size)
			shard.position.set(radius * Math.cos(a), 1.64 * radius * Math.sin(a), depth + Math.cos(spin) * 1.5)
			shard.rotation.set(spin, a + radius, 1.74 * spin)
			shard.scale.set(size, size * (i % 3 ? .35 : .73), size * (i % 5 ? .24 : 1.48))
			shard.updateMatrix()
			this.debris.setMatrixAt(i, shard.matrix)
		}
		this.debris.instanceMatrix.needsUpdate = true
	}

	updateTrace(snap: TraceSnapshot) {
		const { gate } = snap
		const latest = snap.events.at(-1)
		this.busy = snap.running || snap.replaying || gate.model.phase === "loading" || gate.sandbox === "checking"
		this.fault = gate.model.phase === "error" || gate.sandbox === "error" || !!latest?.isError || latest?.status === "error"
		updateRack(this.channels, snap)
		const u = this.signal.material.uniforms
		u.color.value.setHex(this.fault ? 0xff1811 : this.busy ? 0xff6d0f : 0xffce78)
		u.load.value = gate.armed ? Math.min(1, snap.events.length / 16) : (gate.model.progress ?? 0) / 100
	}

	updateTime(seconds: number, animate: boolean) {
		const dt = animate && this.last ? Math.min(0.08, seconds - this.last) : 0
		this.time += dt
		this.last = seconds
		this.terminals.updateLamps(this.busy, this.fault, this.time)
		this.signal.material.uniforms.time.value = this.time
		if (dt) this.tumble(dt)
	}

	dispose() {
		this.terminals.dispose()
		this.ground.getRenderTarget().dispose()
		this.film.dispose()
	}
}
