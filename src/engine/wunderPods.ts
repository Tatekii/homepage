import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import type { CommandCrew } from "./commandCrew"
import type { CommandDisplays } from "./commandDisplays"
import { MAGI_ROLES, type MagiIndicator } from "./magiIndicators"
import { createTerminalGlass } from "./terminalGlass"
import { WunderRig } from "./wunderRig"

type Point = [number, number, number]
const black = 0x0c151c, rubber = 0x17252e, steel = 0x3d585c, alloy = 0x859894
const paint = 0x263e45, cream = 0xd7d2b7, orange = 0xb83927, yellow = 0xf4ae51

// Face the bow (-Z). The two upper posts share a deck, the seven lower pods
// have their own suspended footrests, restraints and aft hydraulic couplings.
export function buildWunderPod(index: number, crew: CommandCrew, displays: CommandDisplays,
	ramp: THREE.Texture, indicator: MagiIndicator): THREE.Group {
	const pod = new THREE.Group()
	pod.name = "pod-" + index
	const command = index <= 2, helm = index === 9, occupied = index !== 7
	if (command) pod.scale.x = 0.8
	const enamel = command ? 0x537076 : helm ? 0x995137 : steel
	const shoulder = helm ? 0xb2ad98 : 0x819594
	const metal = new WunderRig()
	const lamps: THREE.BufferGeometry[] = []

	// All rigid surfaces, including switch caps, fasteners and stencils, share a draw.
	function part(geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number,
		frame?: THREE.Matrix4, outline = false) {
		geometry.translate(x, y, z)
		if (frame) geometry.applyMatrix4(frame)
		metal.add(geometry, color, outline)
	}
	function box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, frame?: THREE.Matrix4) {
		part(new THREE.BoxGeometry(w, h, d), c, x, y, z, frame)
	}
	function casing(c: number, x: number, y: number, z: number, w: number, h: number, d: number, cut: number,
		frame?: THREE.Matrix4, horizontal = false) {
		const a = w / 2, b = (horizontal ? d : h) / 2, t = horizontal ? h : d
		const shape = new THREE.Shape().moveTo(-a + cut, -b).lineTo(a - cut, -b)
			.lineTo(a, -b + cut).lineTo(a, b - cut).lineTo(a - cut, b).lineTo(-a + cut, b)
			.lineTo(-a, b - cut).lineTo(-a, -b + cut).closePath()
		const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2)
		if (horizontal) g.rotateX(-Math.PI / 2)
		part(g, c, x, y, z, frame, true)
	}
	function pipe(c: number, r: number, ...points: Point[]) {
		metal.cable(points, r, c)
	}
	// Side elevations are drawn in (z, y), then extruded across the seat.
	function flank(x: number, w: number, c: number, points: number[][]) {
		const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)))
		const plate = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false })
		part(plate.rotateY(Math.PI / 2), c, x - w / 2, 0, 0, undefined, true)
	}
	function panel(x: number, y: number, z: number, yaw = 0, pitch = 0) {
		return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ")).setPosition(x, y, z)
	}
	function display(label: string, frame: THREE.Matrix4, texture: THREE.Texture, w: number, h: number) {
		const glass = createTerminalGlass(w, h, texture, true)
		glass.geometry.scale(1, 1, 0.05 * w)
		glass.geometry.computeVertexNormals()
		glass.name = pod.name + "-" + label
		glass.applyMatrix4(frame)
		pod.add(glass)
	}

	function stencil(frame: THREE.Matrix4) {
		// Seat numbers are stencilled in geometry so they stay legible in the wide view.
		casing(black, 0, 0, 0, 0.517, 0.301, 0.026, 0.027, frame)
		for (const [digit, x] of [[0, -0.084], [index, 0.084]]) {
			const segments = ["abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg"][digit]
			for (const segment of segments) {
				const horizontal = "adg".includes(segment)
				const dx = horizontal ? 0 : "bc".includes(segment) ? 0.051 : -0.051
				const dy = horizontal ? (segment === "a" ? 0.095 : segment === "d" ? -0.095 : 0) : "bf".includes(segment) ? 0.047 : -0.047
				box(cream, x + dx, dy, 0.014, horizontal ? 0.107 : 0.031, horizontal ? 0.025 : 0.077, 0.005, frame)
			}
		}
	}
	const role = MAGI_ROLES[(index - 1) % 3]
	// The two officers share a deck. Keep the central view clear by hanging
	// the second CRT from a tall, outboard swivel frame on each lectern.
	const outer = index === 1 ? -1 : 1
	const rack = panel(outer * 0.754, 1.32, -0.426, -outer * 1.34)
	if (command) {
		for (const s of [-1, 1]) {
			const x = s * 0.385
			casing(black, x, 0.038, -0.81, 0.26, 0.076, 0.58, 0.059, undefined, true)
			casing(steel, x, 0.14, -0.87, 0.198, 0.19, 0.30, 0.046)
			metal.link([x, 0.145, -0.87], [x, 0.91, -0.96], 0.084, paint)
			metal.pin([x, 0.84, -0.95], 0.129)
			pipe(rubber, 0.032, [x, 0.06, -0.65], [x + s * 0.072, 0.48, -0.68], [s * 0.70, 0.86, -0.90])
			pipe(alloy, 0.028, [x, 0.21, -0.89], [s * 0.54, 0.53, -0.95], [s * 0.69, 0.72, -0.92], [s * 0.69, 0.92, -0.89])
			// Braced handgrips flank the sloping instrument shelf.
			metal.rod([s * 0.48, 0.93, -0.63], [s * 0.48, 1.09, -0.36], 0.024, alloy)
			metal.rod([s * 0.48, 1.09, -0.36], [s * 0.48, 1.09, -0.16], 0.035, black)
			metal.rod([s * 0.48, 1.09, -0.16], [s * 0.48, 1.09, -0.13], 0.035, orange)
			// A split guard runs back along the ankles, stopping short of the stair edge.
			metal.rod([s * 0.37, 0.16, -0.83], [s * 0.37, 0.065, 0.18], 0.053, rubber)
			casing(steel, s * 0.37, 0.056, 0.18, 0.157, 0.112, 0.204, 0.043)
			box(yellow, s * 0.37, 0.114, 0.18, 0.103, 0.005, 0.034)
		}
		for (const s of [-1, 1]) {
			const x = s * 0.354
			// Inset the aft leg to clear the edge of the platform.
			const offset = s === outer ? 0.061 : 0
			casing(black, x, -0.518, -0.148 + offset, 0.122, 1.52, 0.126, 0.048, rack)
			box(paint, x, -0.22, -0.185, 0.086, 1.36, 0.082, rack)
			casing(steel, x, 0.056, -0.123, 0.113, 0.83, 0.14, 0.043, rack)
			for (const y of [-0.37, 0.39]) box(orange, x, y, -0.128, 0.122, 0.042, 0.112, rack)
			casing(steel, x, -1.26, -0.135 + offset, 0.19, 0.117, 0.18, 0.039, rack, true)
		}
		casing(paint, 0, 0.216, -0.106, 0.658, 0.309, 0.192, 0.035, rack)
		casing(black, 0, 0.216, -0.02, 0.62, 0.284, 0.03, 0.028, rack)
		display("rear", rack.clone().multiply(panel(0, 0.216, 0)), displays.stations[role], 0.573, 0.235)
		box(steel, 0, -0.583, -0.154, 0.809, 0.355, 0.084, rack)
		stencil(rack.clone().multiply(panel(0, -0.583, -0.097)))
		for (const s of [-1, 1]) {
			const x = outer * (0.84 + s * 0.042)
			metal.rod([x, 0, -0.23], [x, 0.09, -0.23], 0.04, steel)
			pipe(s > 0 ? black : paint, 0.028, [x, 0.057, -0.23], [x + outer * 0.12, 0.67, -0.038],
				[x + outer * 0.15, 1.45, -0.2], [x + outer * 0.07, 1.54, -0.436])
		}
		box(black, 0, 0.416, -0.098, 0.64, 0.064, 0.116, rack)
		lamps.push(new THREE.PlaneGeometry(0.24, 0.053).translate(0, 0.416, -0.038).applyMatrix4(rack))
		// Twin optical sights above the captain's port-hand repeater.
		if (index === 1) for (const s of [-1, 1]) {
			const x = s * 0.093
			box(paint, x, 0.485, -0.146, 0.088, 0.149, 0.112, rack)
			for (const [r, z, depth, c] of [[0.082, -0.145, 0.27, rubber], [0.087, -0.08, 0.023, alloy],
				[0.068, -0.006, 0.055, steel], [0.059, 0.019, 0.022, black], [0.039, 0.03, 0.009, 0x2f9b9d]]) {
				part(new THREE.CylinderGeometry(r, r, depth, 12).rotateX(Math.PI / 2), c, x, 0.55, z, rack)
			}
		}
	} else {
		// The sole is a narrow suspended keel, with angled toe guards and armature sockets.
		casing(black, 0, -0.19, -0.25, 0.79, 0.19, 1.66, 0.21, undefined, true)
		casing(paint, 0, -0.085, -0.29, 1.09, 0.11, 1.88, 0.26, undefined, true)
		casing(rubber, 0, -0.015, -0.31, 1.02, 0.03, 1.78, 0.24, undefined, true)
		casing(steel, 0, 0.22, 0.15, 0.55, 0.46, 0.74, 0.11)
		casing(black, 0, 0.53, 0.40, 0.52, 0.49, 0.56, 0.10)
		for (const [r, z, c] of [[0.266, 0.59, steel], [0.224, 0.66, black], [0.189, 0.69, orange]]) {
			part(new THREE.CylinderGeometry(r, r, 0.10, 12).rotateX(Math.PI / 2), c, 0, 0.52, z)
		}
		for (const s of [-1, 1]) {
			box(steel, s * 0.17, 0.005, -0.46, 0.26, 0.015, 0.47)
			for (let i = 0; i < 7; i++) box(black, s * 0.17, 0.014, -0.64 + i * 0.062, 0.235, 0.007, 0.022)
			box(alloy, s * 0.508, -0.003, -0.26, 0.039, 0.048, 1.27)
			box(orange, s * 0.521, -0.091, -0.29, 0.054, 0.04, 1.12)
			pipe(black, 0.041, [s * 0.19, 0.53, 0.57], [s * 0.43, 0.15, 0.48], [s * 0.5, -0.20, 0.16],
				[s * 0.50, -0.31, -0.48], [s * 0.48, 0.17, -0.91], [s * 0.39, 0.7, -1.04])
		}

		// Ejection bucket, split head restraint and shoulder latches.
		casing(black, 0, 0.492, -0.02, 0.84, 0.151, 0.76, 0.095, undefined, true)
		casing(0x573c3c, 0, 0.591, -0.026, 0.69, 0.11, 0.62, 0.087, undefined, true)
		casing(paint, 0, 1.017, 0.315, 0.729, 1.07, 0.174, 0.151)
		casing(0x36292f, 0, 1.032, 0.195, 0.619, 0.852, 0.098, 0.142)
		casing(enamel, 0, 1.454, 0.354, 0.54, 0.32, 0.23, 0.074)
		casing(rubber, 0, 1.451, 0.197, 0.462, 0.246, 0.113, 0.070)
		for (const s of [-1, 1]) {
			// A raked shell cradles the pilot, with the round restraint lock outside it.
			flank(s * 0.376, 0.094, steel, [[0.346, 0.56], [0.455, 0.86], [0.477, 1.333], [0.348, 1.594],
				[0.22, 1.623], [0.138, 1.307], [-0.043, 1.195], [-0.112, 1.052], [0.054, 0.686]])
			flank(s * 0.424, 0.021, shoulder, [[0.141, 0.863], [0.421, 0.958], [0.464, 1.338],
				[0.337, 1.573], [0.256, 1.599], [0.151, 1.289], [-0.032, 1.18], [-0.099, 1.054]])
			flank(s * 0.44, 0.031, paint, [[0.01, 0.953], [0.355, 0.913], [0.457, 1.046],
				[0.418, 1.144], [0.173, 1.25], [-0.011, 1.124]])
			for (const [r, x, c] of [[0.159, 0.46, black], [0.144, 0.475, paint],
				[0.129, 0.487, 0x672426], [0.114, 0.495, 0xac302a], [0.077, 0.499, 0xb73e30]]) {
				part(new THREE.CylinderGeometry(r, r, 0.025, 24).rotateZ(Math.PI / 2), c, s * x, 1.077, 0.167)
			}
			for (let a = 0; a < 6; a++) {
				const angle = a * Math.PI / 3
				part(new THREE.BoxGeometry(0.033, 0.012, 0.041).rotateX(angle), 0xbb7040, s * 0.493,
					1.077 - 0.141 * Math.sin(angle), 0.167 + 0.141 * Math.cos(angle))
			}
			for (const [y, z] of [[1.459, 0.272], [1.102, -0.04], [0.998, 0.313]])
				metal.rod([s * 0.428, y, z], [s * 0.46, y, z], 0.013, black, 0.013, 6)
			box(black, s * 0.37, 1.29, 0.472, 0.11, 0.093, 0.011)
			lamps.push(new THREE.PlaneGeometry(0.092, 0.076).translate(s * 0.37, 1.29, 0.48))
			flank(s * 0.423, 0.152, enamel, [[0.281, 0.615], [0.268, 0.814], [-0.224, 0.886],
				[-0.384, 0.849], [-0.363, 0.782], [-0.263, 0.71], [-0.055, 0.633]])
			flank(s * 0.423, 0.17, black, [[0.251, 0.804], [0.21, 0.886], [-0.25, 0.946],
				[-0.385, 0.9], [-0.385, 0.845], [-0.222, 0.877]])
			box(rubber, s * 0.497, 0.744, 0.021, 0.012, 0.062, 0.304)
			box(alloy, s * 0.503, 0.744, 0.021, 0.014, 0.023, 0.23)
			metal.rod([s * 0.436, 0.865, -0.327], [s * 0.436, 0.988, -0.36], 0.027, rubber, 0.034)
			metal.rod([s * 0.436, 0.988, -0.36], [s * 0.436, 1.002, -0.364], 0.026, orange)
			pipe(steel, 0.022, [s * 0.41, 0.78, 0.18], [s * 0.49, 0.92, 0.285], [s * 0.48, 1.04, 0.34], [s * 0.39, 1.25, 0.32])
			pipe(black, 0.027, [s * 0.35, 1.23, 0.46], [s * 0.32, 1.15, 0.52], [s * 0.32, 0.82, 0.565], [s * 0.2, 0.59, 0.59])
			if (!occupied) {
				pipe(orange, 0.024, [s * 0.336, 1.31, 0.112], [s * 0.195, 1.22, 0.109], [s * 0.107, 0.717, 0.097], [s * 0.245, 0.631, 0.077])
				box(alloy, s * 0.11, 0.745, 0.092, 0.085, 0.079, 0.066)
			}
		}

		stencil(panel(0, 1.454, 0.477))
		for (const s of [-1, 1]) {
			box(black, s * 0.124, 1.615, 0.372, 0.148, 0.008, 0.11)
			for (let j = -1; j <= 1; j++) box(steel, s * 0.124, 1.619, 0.372 + j * 0.028, 0.11, 0.01, 0.014)
		}
		casing(enamel, 0, 1.022, 0.424, 0.556, 0.50, 0.099, 0.057)
		box(black, 0, 1.101, 0.474, 0.473, 0.219, 0.026)
		display("rear", panel(0, 1.101, 0.49), displays.stations[role], 0.427, 0.17)
		for (let i = 0; i < 3; i++) box(black, 0, 0.86 + i * 0.04, 0.475, 0.331, 0.017, 0.017)

		// Paired risers carry the keyboard and a swept three-monitor instrument rack.
		for (const s of [-1, 1]) {
			part(new THREE.BoxGeometry(0.128, 0.856, 0.174).rotateX(-0.237), paint, s * 0.397, 0.394, -0.992, undefined, true)
			box(steel, s * 0.42, 0.025, -0.56, 0.089, 0.083, 0.10)
			pipe(alloy, 0.026, [s * 0.42, 0.029, -0.56], [s * 0.55, 0.48, -0.89], [s * 0.66, 0.77, -0.84], [s * 0.68, 0.89, -0.925])
		}
	}

	const lift = command ? 0.105 : 0
	for (const s of [-1, 1]) {
		box(black, s * 0.71, lift + 0.867, -0.925, 0.17, 0.132, 0.16)
		box(paint, s * 0.30, lift + 0.854, -1.13, 0.16, 0.158, 0.15)
		box(orange, s * 0.30, lift + 0.874, -1.13, 0.174, 0.032, 0.159)
		metal.rod([s * 0.444, lift + 0.784, -1.201], [s * 0.444, lift + 0.784, -1.213], 0.016, black, 0.016, 6)
		casing(steel, s * 0.636, lift + 0.79, -0.802, 0.461, 0.139, 0.464, 0.081, undefined, true)
		box(black, s * 0.597, lift + 0.86, -0.74, 0.289, 0.03, 0.28)
		for (let i = 0; i < 3; i++) {
			const z = -0.817 + i * 0.078
			const angle = s * (i - 1) * 0.86
			part(new THREE.CylinderGeometry(0.036, 0.037, 0.008, 12), cream, s * 0.522, lift + 0.876, z)
			part(new THREE.CylinderGeometry(0.025, 0.032, 0.04, 12), steel, s * 0.522, lift + 0.898, z)
			part(new THREE.BoxGeometry(0.008, 0.004, 0.022).translate(0, 0, -0.014).rotateY(angle),
				cream, s * 0.522, lift + 0.919, z)
			box(rubber, s * 0.618, lift + 0.881, z, 0.068, 0.012, 0.059)
			part(new THREE.BoxGeometry(0.048, 0.027, 0.045).rotateX(i === 1 ? -0.35 : 0.35),
				i === 2 ? orange : alloy, s * 0.618, lift + 0.902, z)
		}
		lamps.push(new THREE.PlaneGeometry(0.22, 0.066).rotateX(-Math.PI / 2).rotateY(Math.PI / 2)
			.translate(s * 0.693, lift + 0.877, -0.74))
	}
	casing(enamel, 0, lift + 0.784, -0.848, 1.133, 0.107, 0.717, 0.085, undefined, true)
	box(rubber, 0, lift + 0.786, -1.208, 0.48, 0.061, 0.011)
	for (let i = -3; i <= 3; i++) box(steel, i * 0.065, lift + 0.786, -1.215, 0.033, 0.033, 0.01)
	box(black, 0, lift + 0.848, -0.658, 0.828, 0.025, 0.263)
	box(black, 0, lift + 0.844, -0.918, 0.836, 0.025, 0.167)
	const scopes = new THREE.Mesh(new THREE.PlaneGeometry(0.803, 0.117), new THREE.MeshBasicMaterial({ map: displays.ribbon }))
	scopes.rotation.x = -Math.PI / 2
	scopes.position.set(0, lift + 0.858, -0.918)
	scopes.name = pod.name + "-scope"
	pod.add(scopes)
	if (helm) {
		// A gimballed yoke replaces the keyboard at the helm.
		casing(steel, 0, 0.892, -0.693, 0.183, 0.113, 0.15, 0.04)
		metal.rod([0, 0.904, -0.774], [0, 0.904, -0.594], 0.069, black)
		metal.rod([0, 0.904, -0.62], [0, 0.904, -0.59], 0.053, orange)
		for (const s of [-1, 1]) {
			metal.rod([0, 0.89, -0.691], [s * 0.245, 0.89, -0.691], 0.026, alloy)
			metal.rod([s * 0.245, 0.876, -0.691], [s * 0.245, 1.026, -0.623], 0.043, black, 0.035)
			metal.rod([s * 0.245, 1.026, -0.623], [s * 0.245, 1.057, -0.61], 0.035, orange)
			for (let i = 0; i < 4; i++) box(steel, s * 0.245, 0.893 + i * 0.033, -0.64 + i * 0.015, 0.052, 0.006, 0.012)
			box(orange, s * 0.375, 0.873, -0.664, 0.021, 0.024, 0.179)
		}
	} else {
		for (let j = 0; j < 4; j++) for (let i = 0; i < 15; i++) {
			if (j === 3 && i >= 5 && i <= 9 && i !== 7) continue
			const key = i === 14 ? orange : j === 0 ? yellow : i % 5 === 0 ? alloy : steel
			const width = j === 3 && i === 7 ? 0.25 : 0.043
			const x = (i - 7) * 0.053, z = -0.736 + j * 0.052
			box(key, x, lift + 0.869, z, width, 0.018, 0.04)
			box(key === steel ? cream : black, x, lift + 0.879, z - 0.004, width * 0.32, 0.002, 0.005)
		}
	}
	for (const s of [-1, 0, 1]) {
		const pedestal = command && s === outer
		const width = pedestal ? 0.573 : s ? 0.482 : command ? 0.76 : 0.867
		const height = pedestal ? 0.235 : s ? 0.223 : command ? 0.305 : 0.348
		// Rake the officers' forward displays under their line of sight.
		const face = pedestal ? rack.clone().multiply(panel(0, -0.151, 0, 0, -0.12))
			: command ? panel(s * 0.677, 1.135, s ? -0.907 : -1.145, -s * 0.682, s ? -0.61 : -0.77)
			: panel(s * 0.714, s ? 1.086 : 1.139, s ? -0.907 : -1.116, -s * 0.682, s ? -0.423 : -0.31)
		casing(paint, 0, 0, -0.098, width + 0.13, height + 0.13, 0.15, 0.051, face)
		casing(enamel, 0, 0, -0.047, width + 0.12, height + 0.12, 0.06, 0.047, face)
		casing(black, 0, 0, -0.018, width + 0.063, height + 0.066, 0.031, 0.025, face)
		const signal = !s && (command || helm) ? displays.main : displays.stations[MAGI_ROLES[(index + 2 + s) % 3]]
		display(s < 0 ? "port" : s > 0 ? "starboard" : "display", face, signal, width, height)
		for (const sign of [-1, 1]) {
			// Separate the physical power strip from the bowed glass.
			box(black, sign * width * 0.34, -height / 2 - 0.024, 0, width * 0.23, 0.04, 0.012, face)
			lamps.push(new THREE.PlaneGeometry(width * 0.21, 0.037)
				.translate(sign * width * 0.34, -height / 2 - 0.024, 0.008).applyMatrix4(face))
			for (const y of [-1, 1]) part(new THREE.CylinderGeometry(0.008, 0.008, 0.007, 6).rotateX(Math.PI / 2),
				alloy, sign * (width / 2 + 0.017), y * (height / 2 + 0.011), 0.001, face)
		}
		// Reverse faces are exposed on a suspended chair. Use vents, rails and a service grip.
		casing(steel, 0, 0, -0.182, width, height, 0.039, 0.037, face)
		for (const sign of [-1, 1]) {
			for (const y of [-1, 1]) part(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 6).rotateX(Math.PI / 2),
				black, sign * (width / 2 + 0.022), y * (height / 2 + 0.022), -0.175, face)
			box(black, sign * width * 0.31, height / 2 + 0.066, -0.101, width * 0.26, 0.006, 0.063, face)
			for (let i = -2; i <= 2; i++) box(steel, width * (sign * 0.31 + i * 0.046), height / 2 + 0.069, -0.101, width * 0.018, 0.006, 0.058, face)
			box(black, sign * width * 0.32, 0, -0.201, width * 0.22, height * 0.72, 0.02, face)
			for (let i = -2; i <= 2; i++) box(paint, sign * width * 0.32, i * height * 0.127, -0.213, width * 0.215, 0.016, 0.013, face)
		}
		if (s) box(orange, 0, 0, -0.208, width * 0.25, height * 0.22, 0.019, face)
		else {
			casing(black, 0, 0, -0.208, 0.251, 0.162, 0.02, 0.02, face)
			lamps.push(new THREE.PlaneGeometry(0.215, 0.128).rotateY(Math.PI).translate(0, 0, -0.22).applyMatrix4(face))
		}
		for (let i = 0; i < 4; i++) part(new THREE.BoxGeometry(0.042, 0.014, 0.01).rotateZ(0.67), yellow,
			(i - 1.5) * 0.073, -height / 2 - 0.03, -0.175, face)
	}

	pod.add(metal.finish("", ramp))
	pod.add(new THREE.Mesh(mergeGeometries(lamps), indicator.material))
	for (const g of lamps) g.dispose()

	if (occupied) {
		const mount = new THREE.Group()
		mount.scale.setScalar(command ? 3.3 : 3.1)
		pod.add(mount)
		const duty = command ? "watch" : helm ? "chart" : role === "tools" ? "service" : "console"
		crew.post(mount, 0, command ? 0 : -0.03, 0, 0, duty, role === "model" ? "reason" : role === "tools" ? "tool" : "context")
	}
	return pod
}
