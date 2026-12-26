import * as THREE from "three"
import type { Vec3 } from "./CommandStage"
import type { CommandDisplays } from "./commandDisplays"
import { createTerminalGlass } from "./terminalGlass"
import { horizonLevel, horizonRadius } from "./wunderHorizon"
import { Casting } from "./casting"

const tau = 2 * Math.PI
const iron = 0x263544, shadow = 0x0b1421, enamel = 0x4e6370, rim = 0x8f9996
const red = 0xcf4725, amber = 0xffaa48, ice = 0x9aeeff

// The armature enters the sphere through a pressure lock under the aft shaft.
// Concentric maintenance walks connect the lock to the foot of the aft bulkhead.
export function buildSocket(ramp: THREE.Texture) {
	const base = new Casting()
	const sleeve = (y: number, high: number, r: number, color: number, upper = r) =>
		base.rod([0, y, 5.78], [0, high, 5.78], r, color, upper, 48)
	sleeve(-19, -13, 9.2, shadow, 13.8)
	sleeve(-13, -12.75, 13.8, iron)
	sleeve(-12.74, -12.68, 11.8, shadow)
	sleeve(-12.67, -12.59, 10.9, enamel)
	sleeve(-12.58, -12.47, 9.3, iron)
	sleeve(-12.45, -10.6, 8.8, shadow, 6.9)
	sleeve(-10.6, -10.43, 6.9, red)
	sleeve(-10.43, -10, 6.9, enamel, 6.3)
	sleeve(-10, -9.9, 5.55, iron)
	sleeve(-9.9, -9.85, 5.1, shadow)
	sleeve(-9.85, -9.7, 4.2, red)
	sleeve(-9.7, -9.43, 4.08, iron)
	sleeve(-9.43, -8.48, 3.32, enamel, 2.92)
	sleeve(-8.48, -8.33, 2.92, shadow)
	for (let j = 0; j < 48; j++) {
		const a = j * tau / 48
		const slot = (r: number, y: number, size: Vec3, color: number) =>
			base.box([Math.sin(a) * r, y, Math.cos(a) * r + 5.78], size, color, [0, a, 0], false)
		slot(5.97, -9.96, [0.64, 0.12, 0.61], j % 4 ? iron : amber)
		slot(3.71, -9.4, [0.39, 0.14, 0.69], j % 2 ? shadow : rim)
		slot(10.05, -12.49, [0.97, 0.25, 1.2], j % 3 ? iron : shadow)
		slot(12.42, -12.62, [1.34, 0.34, 0.67], j % 3 ? shadow : red)
		if (j % 3) continue
		slot(7.89, -11.61, [0.75, 2.1, 1.83], iron)
		slot(7.36, -10.53, [0.47, 0.11, 0.44], rim)
		slot(4.99, -9.75, [0.43, 0.63, 0.55], enamel)
		slot(4.99, -9.41, [0.36, 0.06, 0.44], ice)
	}
	return base.finish("docking-collar", ramp)
}

export function buildBulkhead(displays: CommandDisplays, ramp: THREE.Texture) {
	const group = new THREE.Group()
	group.name = "aft-bulkhead"
	group.position.set(0, 1.5, 14.6)
	group.rotation.y = Math.PI
	const hull = new Casting()
	const light = new Casting()
	const arc = (r: number, z: number, radius: number, color: number, glow = false) =>
		(glow ? light : hull).add(new THREE.TorusGeometry(r, radius, 8, 96).translate(0, 0, z), color)
	const drum = (r: number, z: number, color: number) => hull.rod([0, 0, z - 1.4], [0, 0, z], r, color, r, 48)
	drum(16.5, -1.35, shadow)
	drum(14.95, -1.05, iron)
	drum(13, -0.75, shadow)
	drum(11.1, -0.58, iron)
	drum(10.55, -0.53, shadow)
	drum(8.16, -0.25, iron)
	drum(7.31, -0.22, shadow)
	drum(6.95, 0, iron)
	drum(5.2, 0.2, shadow)
	for (const [r, z, t, c] of [[15, -1, 0.18, red], [14.35, -0.56, 0.44, iron], [13.12, -0.45, 0.21, shadow], [11.78, -0.64, 0.16, rim],
		[10.8, -0.35, 0.14, red], [8.43, 0.2, 0.4, iron], [7.8, 0.16, 0.12, rim], [6.85, 0.27, 0.12, enamel], [5.29, 0.4, 0.23, enamel]]) arc(r, z, t, c)
	for (const [r, z, t, c] of [[14.85, -0.32, 0.046, amber], [11.45, -0.6, 0.052, ice], [8.07, 0.5, 0.045, ice], [5, 0.48, 0.047, amber]]) arc(r, z, t, c, true)
	for (let j = 0; j < 48; j++) {
		const a = j * tau / 48
		const slot = (r: number, z: number, size: Vec3, color: number, glow = false) => {
			(glow ? light : hull).box([Math.cos(a) * r, Math.sin(a) * r, z], size, color, [0, 0, a], false)
		}
		slot(12.59, -0.48, [1.36, 1.51, 0.6], j % 3 ? iron : enamel)
		slot(12.65, -0.16, [0.79, 1.32, 0.16], shadow)
		slot(12.65, -0.06, [0.19, 1.18, 0.09], j % 3 ? enamel : amber, j % 3 === 0)
		slot(9.74, -0.1, [1.64, 1.14, 0.62], j % 2 ? iron : shadow)
		slot(10.1, 0.27, [0.11, 0.88, 0.15], j % 3 ? enamel : red)
		slot(9.18, 0.25, [0.14, 0.65, 0.12], j % 4 ? shadow : amber, j % 4 === 0)
		slot(6.12, 0.07, [0.92, 0.69, 0.34], j % 4 ? enamel : iron)
		slot(6.12, 0.25, [0.7, 0.08, 0.08], shadow)
		if (j % 6 !== 0) continue
		slot(12.45, 0.45, [6.95, 0.81, 0.95], shadow)
		slot(12.43, 1, [5.46, 0.36, 0.21], enamel)
		slot(14.55, 1.17, [1.22, 0.68, 0.32], red)
		slot(10.99, 1.15, [1.15, 0.2, 0.14], ice, true)
	}
	for (const s of [-1, 1]) {
		hull.box([s * 2.28, -1.08, 0.52], [4.48, 7.6, 0.7], enamel)
		hull.box([s * 2.28, -1.08, 0.91], [3.88, 7, 0.14], iron)
		for (const y of [-3.7, -2.78, -1.86, -0.94, -0.02, 0.9]) {
			hull.box([s * 2.28, y, 0.98], [3.76, 0.063, 0.08], shadow)
		}
		hull.box([s * 0.52, -1, 1.08], [0.44, 6.5, 0.35], shadow)
		light.box([s * 0.52, -1, 1.28], [0.082, 5.87, 0.05], amber)
		for (let i = 0; i < 4; i++) {
			const x = 5.15 + i * 0.36
			hull.cable([[s * x, -14.4, 3.7], [s * x, -12, 1], [s * x, -3.5, 1], [s * x, 0.7, 1.8], [s * 4, 3 + i * 0.22, 1], [s * 2, 6, 0]], 0.155, i === 2 ? red : shadow)
		}
	}
	// Aft repeaters are physical CRTs, driven by the same three circuits as the pods.
	for (const [i, map] of Object.values(displays.stations).entries()) {
		const x = (i - 1) * 4.15
		hull.box([x, 5.6, 0.3], [3.86, 1.60, 1.4], shadow)
		hull.box([x, 5.6, 1.36], [4.04, 2.01, 1.53], iron)
		hull.box([x, 5.6, 2.18], [3.88, 1.77, 0.18], shadow)
		const screen = createTerminalGlass(3.67, 1.47, map)
		screen.name = "aft-display-" + (i + 1)
		screen.geometry.scale(1, 1, 0.23)
		screen.position.set(x, 5.6, 2.3)
		group.add(screen)
		light.box([x, 6.62, 1.88], [3.76, 0.059, 0.095], ice)
	}
	group.add(hull.finish("pressure-door", ramp))
	group.add(light.finish("aft-lamps"))
	return group
}

// Partial annular ribs carry the display tiles. Their front faces stay behind
// the projected instruments and leave the bow entirely open.
export function buildCanopy(ramp: THREE.Texture) {
	const hull = new Casting()
	for (const [z, r] of [[-8, 18.85], [1.86, 20.25], [10.5, 17.04]]) {
		for (const [offset, t, tone] of [[0, 0.31, shadow], [0.38, 0.11, enamel], [-0.32, 0.063, red]]) {
			hull.add(new THREE.TorusGeometry(r, t, 8, 96).translate(0, 3, z + offset), tone)
		}
		for (let i = 0; i < 32; i++) {
			const angle = i * tau / 32
			const clamp = (d: number, offset: number, size: Vec3, paint: number) =>
				hull.box([(r + d) * Math.cos(angle), 3 + (r + d) * Math.sin(angle), z + offset], size, paint, [0, 0, angle], false)
			clamp(0, 0, [0.73, 1.12, 1.06], iron)
			clamp(0, 0.54, [0.68, 0.92, 0.08], enamel)
			clamp(0, 0.59, [0.45, 0.72, 0.03], shadow)
			clamp(-0.39, 0, [0.13, 0.9, 0.92], shadow)
			for (const s of [-1, 1]) {
				clamp(0.11 * s, 0.61, [0.13, 0.55, 0.03], i % 4 ? rim : amber)
				clamp(-0.46, s * 0.26, [0.05, 0.63, 0.12], i % 4 ? enamel : amber)
			}
		}
	}
	for (let i = 0; i < 12; i++) {
		const a = (i + 0.5) * tau / 12
		const at = (r: number, z: number): Vec3 => [r * Math.cos(a), 3 + r * Math.sin(a), z]
		const rail = [at(18.85, -8), at(20.25, 1.86), at(17.04, 10.5), at(14.18, 16.18)]
		hull.cable(rail, 0.42, iron)
		hull.cable(rail.map(([x, y, z]) => [x * 0.982, 3 + (y - 3) * 0.982, z]), 0.105, amber)
	}
	return hull.finish("canopy", ramp)
}

// Optical coating of the spherical screen. The projected feed is brightest
// straight ahead. The individual display tiles are visible at grazing angles.
export function buildLens() {
	const material = new THREE.ShaderMaterial({
		side: THREE.BackSide, transparent: true, depthWrite: false,
		uniforms: { tactical: { value: 1 }, load: { value: 0 } },
		vertexShader: `
			varying vec3 ray;
			void main() {
				ray = normal;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
			}`,
		fragmentShader: `
			varying vec3 ray;
			uniform float tactical;
			uniform float load;
			float stripe(float v, float size) {
				float aa = max(.0002,fwidth(v)*.5);
				return 1. - smoothstep(size-aa,size+aa,abs(v));
			}
			void main() {
				vec3 d = normalize(ray);
				float incidence = max(0., -d.z);
				float shade = .54 - .38 * incidence + .16 * smoothstep(.21, .75, -d.y);
				vec2 cell = vec2(1., 1.73205);
				vec2 p = vec2(atan(d.x,-d.z)*9.55, asin(clamp(d.y,-1.,1.))*9.55);
				vec2 a = mod(p, cell) - cell*.5;
				vec2 b = mod(p+cell*.5,cell) - cell*.5;
				vec2 h = abs(dot(a,a) < dot(b,b) ? a : b);
				float edge = max(h.x, dot(h, vec2(.5,.866025)));
				float aa = max(.004, .5 * fwidth(edge));
				float tile = smoothstep(.495 - aa, .495 + aa, edge) * min(1., .007 / aa);
				tile *= 1. - smoothstep(.78, .96, abs(d.y));
				vec3 glass = mix(vec3(.003,.016,.058),vec3(.02,.065,.13),max(0.,d.y));
				// Optical tactical filter. The horizon, bearing band and
				// instrument scale all lie on the curved screen, behind the seats.
				float lat = d.y - (${horizonLevel});
				float bearing = atan(d.x,-d.z);
				float rim = exp(-abs(lat)*36.);
				float sea = (1.-smoothstep(-.01,.01,lat));
				float ticks = stripe(fract(bearing*57.2958+.5)-.5,.13);
				float scale = ticks * stripe(lat+.037,.018) + stripe(lat+.073,.0018);
				float marks = step(.47,fract(bearing*25.465)) * stripe(lat+.115,.012);
				float ring = stripe(lat+.208,.047);
				float notch = stripe(fract(bearing*103.+.5)-.5,.205);
				float slats = step(.26,fract(bearing*37.+lat*7.))*stripe(lat+.146,.008);
				float inner = .28 + d.y;
				float apron = (1.-smoothstep(-.37,.0,inner)) * (1.-smoothstep(.7,1.,-d.y));
				float nav = stripe(fract((d.y-.04)*8.)-.5,.006)*apron*.36;
				nav += stripe(fract(bearing*7.639)-.5,.012)*apron*.22;
				vec3 tint = mix(vec3(.009,.0004,.001), vec3(.06,.005,.006), smoothstep(-.06,.17,d.y));
				tint += sea * vec3(.34,.001,.002) * (.68 + .21*cos(lat*54.) + .18*cos(lat*163.));
				tint *= 1.-.81*ring-.42*slats;
				tint += vec3(.27,.003,.008)*notch*(stripe(lat+.146,.022)+stripe(lat+.26,.016));
				tint += vec3(.97,.176,.015)*(rim + .20*scale + .17*marks + nav*.66);
				tint += vec3(.91,.118,.012)*sea*exp(lat*12.)*(.45+.41*sin(110.*bearing)+.25*sin(247.*bearing));
				tint += vec3(1.,.61,.18)*stripe(lat,.005);
				tint += vec3(.25,.017,.012)*load*exp(-abs(lat+.07)*5.);
				float ink = clamp(shade + tile*.1,0.,.88);
				gl_FragColor = vec4(mix(glass, tint, tactical)+vec3(.14,.31,.34)*tile*pow(1.-tactical, 3.),
					mix(ink, .87 - sea*.26, tactical));
				#include <colorspace_fragment>
			}`
	})
	const dome = new THREE.Mesh(new THREE.SphereGeometry(horizonRadius, 96, 48), material)
	dome.name = "projection-dome"
	dome.position.y = 3
	dome.renderOrder = -10
	return dome
}

// The two tall control stands bolt to the same suspended platform, with
// a short maintenance step up to the cap of the hydraulic column.
export function buildWatchDeck(ramp: THREE.Texture) {
	const deck = new Casting()
	// The two staggered consoles have a common rear landing and a narrow bow.
	for (let j = 0; j < 6; j++) {
		const z = 1.56 + j * 0.64, span = j < 2 ? 3 : 5
		const mid = (span - 3) * 0.346
		deck.box([mid, 3.49, z], [0.692*span, 0.24, 0.64], shadow)
		for (let i = -1; i < span - 1; i++) {
			const x = i * 0.692
			deck.box([x, 3.64, z], [0.685, 0.074, 0.632], i === 0 ? 0x3a4645 : 0x485352)
			for (const dx of [-0.27, 0.27]) deck.rod([x+dx,3.67,z+.224],[x+dx,3.682,z+.224],.019,shadow)
		}
		for (const side of [-1,1]) {
			const x=mid+side*span*.346
			deck.box([x,3.57,z],[.07,.16,.64],iron)
			deck.box([x,3.656,z],[.028,.02,.53],j%2 ? rim : amber)
			if (j>1 || side<0) deck.box([x,3.418,z],[.14,.09,.262],enamel)
		}
	}
	// The port repeater sits one bay forward of the starboard repeater.
	for (const [x, front] of [[-1.038, 2.59], [2.422, 3.66]]) {
		const end = 4.86
		for (const z of [front, end]) {
			deck.box([x, 3.61, z], [0.125, 0.24, 0.15], iron)
			deck.rod([x, 3.68, z], [x, 4.92, z], 0.028, enamel)
			for (const y of [3.73, 4.86]) deck.rod([x, y, z], [x, y + 0.066, z], 0.048, rim)
			deck.rod([x, 4.926, z], [x, 4.951, z], 0.042, red)
		}
		deck.rod([x, 4.88, front], [x, 4.88, end], 0.026, rim)
		deck.rod([x, 4.88, front + 0.16], [x, 4.88, end - 0.16], 0.034, iron)
	}
	for (let i = 0; i < 3; i++) {
		deck.box([0,3.72+i*.162,4.16+i*.246],[.64,.085,.25],iron)
		deck.box([0,3.77+i*.162,4.08+i*.246],[.6,.02,.028],rim)
	}
	return deck.finish("watch-deck", ramp)
}
