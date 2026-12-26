import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import type { LoopPhase } from "../thread/ThreadGraph"
import { CREW_GROUPS, type CrewGroup, type CrewReading, type CrewTask } from "./CommandStage"

type Duty = CrewGroup
type Part = [THREE.BufferGeometry, number, x: number, y: number, z: number, pitch?: number]

/** Bake the rigid pieces of each joint into one draw, including its uniform colors. */
function assembly(parts: Part[]): THREE.BufferGeometry {
	const geometries = parts.map(([shape, color, x, y, z, pitch = 0]) => {
		const geometry = shape.index ? shape.toNonIndexed() : shape
		if (geometry !== shape) shape.dispose()
		geometry.rotateX(pitch)
		geometry.translate(x, y, z)
		const rgb = new THREE.Color(color)
		const colors = new Float32Array(geometry.getAttribute("position").count * 3)
		for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
		geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))
		return geometry
	})
	const merged = mergeGeometries(geometries)!
	for (const g of geometries) g.dispose()
	return merged
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const oval = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 10, 6).scale(x, y, z)
const coat = 0xc0c8c4
const trim = 0x343d48
const piping = 0xa85242
const boots = 0x292d38

/** Elliptical sections give faces a jaw and tunics a tailored shoulder/waist silhouette. */
function sections(rings: [y: number, width: number, depth: number, offsetZ?: number][]) {
	const g = new THREE.CylinderGeometry(1, 1, 1, 12, rings.length - 1)
	const p = g.getAttribute("position")
	for (let i = 0; i < p.count; i++) {
		const [y, width, depth, z = 0] = rings[Math.round((p.getY(i) + 0.5) * (rings.length - 1))]
		p.setXYZ(i, p.getX(i) * width, y, p.getZ(i) * depth + z)
	}
	g.computeVertexNormals()
	return g
}

function footwear(x: number, y: number, z: number): Part[] {
	// Both ends of the outsole retain the contact coordinates used by the walking rig.
	const sole = new THREE.Shape().moveTo(-0.013, 0.0675).lineTo(0.013, 0.0675)
		.lineTo(0.028, 0.050).lineTo(0.031, 0.025).lineTo(0.025, -0.035)
		.lineTo(0.017, -0.0395).lineTo(-0.017, -0.0395).lineTo(-0.025, -0.035)
		.lineTo(-0.030, 0.026).lineTo(-0.026, 0.052).closePath()
	const upper = new THREE.ExtrudeGeometry(sole, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2)
	const surface = upper.getAttribute("position")
	for (let i = 0; i < surface.count; i++) {
		const px = surface.getX(i), pz = surface.getZ(i)
		if (surface.getY(i) > 0.5) {
			const rise = THREE.MathUtils.smoothstep(pz, -0.068, 0.018)
			surface.setXYZ(i, px * 0.88, 0.023 + rise * 0.024, pz * 0.9 + 0.002)
		} else surface.setXYZ(i, px, 0.008, pz)
	}
	upper.computeVertexNormals()
	return [
		[new THREE.ExtrudeGeometry(sole, { depth: 0.009, bevelEnabled: false }).rotateX(-Math.PI / 2), 0x1f232c, x, y, z],
		[upper, boots, x, y, z],
		[sections([[0.023, 0.025, 0.026], [0.046, 0.024, 0.024], [0.062, 0.022, 0.024]]), boots, x, y, z + 0.006],
	]
}

type Haircut = "knot" | "crop" | "bob" | "quiff"
type Officer = "lead" | "deputy"

const flightSuit = 0x50686f
const overcoat = { lead: 0xb65540, deputy: 0x818771 }

// A shallow communications shell sits clear of the bridge of the nose. Its
// side plates and microphone turn with the operator, independently of the coat.
function flightHelmet(officer: Officer): Part[] {
	const enamel = officer === "lead" ? 0x3d535e : 0xccc2a2
	const band = (y: number, height: number, radius: number, angle: number): THREE.BufferGeometry =>
		new THREE.CylinderGeometry(radius, radius, height, 24, 1, true, Math.PI - angle, angle * 2)
			.scale(1, 1, 1.1).translate(0, y, 0)
	const parts: Part[] = [
		[sections([[0.076, 0.056, 0.055], [0.095, 0.054, 0.055], [0.112, 0.044, 0.043],
			[0.121, 0.026, 0.024], [0.124, 0.012, 0.012]]), enamel, 0, 0, 0],
		[sections([[0.073, 0.055, 0.057], [0.078, 0.057, 0.058]]), boots, 0, 0, 0],
		[band(0.083, 0.009, 0.0565, 1.32), 0xf0a14d, 0, 0, 0],
		[band(0.095, 0.003, 0.055, 0.65), 0xc5cbc0, 0, 0, 0],
		[sections([[0.072, 0.05, 0.063, -0.006], [0.074, 0.054, 0.063, -0.005],
			[0.078, 0.054, 0.058, -0.002]]), trim, 0, 0, 0],
		[box(0.037, 0.016, 0.012), trim, 0, 0.087, 0.052],
		[box(0.025, 0.003, 0.004), 0xebba77, 0, 0.09, 0.059],
	]
	for (const side of [-1, 1]) {
		parts.push([box(0.010, 0.057, 0.026).rotateZ(side * 0.15), enamel, side * 0.051, 0.066, 0.007])
		for (let i = 0; i < 3; i++) parts.push(
			[box(0.004, 0.011, 0.004).rotateZ(side * 0.53), boots, side * (0.051 - i * 0.0004), 0.099, i * 0.007 - 0.007])
		for (const [radius, offset, color] of [[0.022, 0.055, boots], [0.018, 0.059, enamel],
			[0.012, 0.063, 0x9b3e26], [0.005, 0.065, 0xe0b684]]) {
			parts.push([new THREE.CylinderGeometry(radius, radius, 0.005, 12).rotateZ(Math.PI / 2), color, side * offset, 0.053, 0.003])
		}
	}
	const stem = new THREE.CatmullRomCurve3([[0.059, 0.042, 0], [0.055, 0.034, -0.036], [0.039, 0.031, -0.05], [0.021, 0.031, -0.054]]
		.map(p => new THREE.Vector3(...p)))
	parts.push([new THREE.TubeGeometry(stem, 10, 0.0017, 5, false), trim, 0, 0, 0],
		[oval(0.009, 0.004, 0.004), boots, 0.02, 0.031, -0.054])
	return parts
}

/** The face terminates at the same hairline ring from which the hair grows. */
function makeHead(style: Haircut, w: number, skin: number, hair: number, flight: boolean, officer?: Officer) {
	const fitted = style === "knot" || style === "bob"
	const profile = [[0.001, 0.013, 0.015, -0.002], [0.016, fitted ? 0.024 : 0.031, 0.032, -0.003],
		[0.035, w - 0.005, 0.041, 0], [0.056, w, 0.045, 0], [0.078, w, 0.043, 0],
		[0.095, 0.032, 0.033, 0.001], [0.108, 0.001, 0.001, 0.003]]
	function section(y: number) {
		let i = 1
		while (i < profile.length - 1 && y > profile[i][0]) i++
		const a = profile[i - 1], b = profile[i], t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1)
		return [THREE.MathUtils.lerp(a[1], b[1], t), THREE.MathUtils.lerp(a[2], b[2], t), THREE.MathUtils.lerp(a[3], b[3], t)]
	}
	function shell(isHair: boolean) {
		const g = new THREE.CylinderGeometry(1, 1, 1, flight ? 36 : 24, flight ? 16 : 12, true)
		const p = g.getAttribute("position")
		for (let i = 0; i < p.count; i++) {
			const x = p.getX(i), z = p.getZ(i), t = p.getY(i) + 0.5
			const front = THREE.MathUtils.smoothstep(-z, 0.03, 0.87)
			const nape = style === "bob" ? 0.011 : style === "crop" ? 0.046 : 0.029
			const fringe = style === "quiff" ? 0.086 : style === "bob" ? 0.076 : 0.080
			const seam = THREE.MathUtils.lerp(nape, fringe, front) + x * front * (style === "bob" ? 0.012 : 0.005)
			const progress = isHair ? 1 - (1 - t) ** 1.65 : t
			const y = isHair ? THREE.MathUtils.lerp(seam, 0.108, progress) : THREE.MathUtils.lerp(0.001, seam, t)
			let [width, depth, center] = section(y)
			if (isHair) {
				if (y > 0.078) {
					const radius = Math.sqrt(Math.max(0, 1 - ((y - 0.078) / 0.030) ** 2))
					const roundness = Math.min(1, t * 8)
					width = THREE.MathUtils.lerp(width, w * radius, roundness)
					depth = THREE.MathUtils.lerp(depth, 0.043 * radius, roundness)
				}
				const volume = Math.min(1, t * 10) * (1 - t)
				const fullness = style === "bob" ? (1 - front) * 0.019 + 0.004 : 0.005
				width += volume * fullness
				depth += volume * fullness
				if (style === "quiff") center -= t * 0.013
			}
			const crown = isHair ? t * (style === "quiff" ? 0.015 : 0.004) : 0
			const part = isHair && style === "quiff" ? -0.010 * t * t : 0
			if (flight && !isHair && z < -0.98) {
				// A single crease in the cheek mesh keeps the profile continuous.
				const bridge = THREE.MathUtils.smoothstep(y, 0.04, 0.045) * (1 - THREE.MathUtils.smoothstep(y, 0.045, 0.062))
				depth += 0.0058 * bridge * Math.max(0, 1 - Math.abs(x) * 5)
			}
			p.setXYZ(i, width * x + part, y + crown, center + depth * z)
		}
		g.computeVertexNormals()
		return g
	}
	// Draw the eye and lid directly along the cheek's curvature. Their edges meet the face.
	function patch(shape: THREE.Shape, atX: number, atY: number, offset: number, slant: number) {
		const g = new THREE.ShapeGeometry(shape, 5), p = g.getAttribute("position")
		for (let i = 0; i < p.count; i++) {
			const x = atX - p.getX(i), y = atY + p.getY(i) + slant * p.getX(i)
			const [width, depth, center] = section(y)
			p.setXYZ(i, x, y, center - depth * Math.sqrt(1 - (x / width) ** 2) - offset)
		}
		g.computeVertexNormals()
		return g
	}
	const parts: Part[] = [[shell(false), skin, 0, 0, 0], [shell(true), hair, 0, 0, 0],
		[oval(0.020, 0.027, 0.019), skin, 0, 0.002, 0.002]]
	if (flight) {
		const lips = new THREE.Shape().moveTo(-0.008, -0.0007).quadraticCurveTo(0, 0.0016, 0.008, -0.0007)
			.quadraticCurveTo(0, -0.0005, -0.008, -0.0007)
		parts.push([patch(lips, 0, 0.032, 0.0007, 0), 0x753e39, 0, 0, 0])
	} else parts.push([oval(0.005, 0.010, 0.006), skin, 0, 0.046, -0.043],
		[oval(0.008, 0.0013, 0.002), 0x955d55, 0, 0.032, -0.041])
	const white = new THREE.Shape().moveTo(-0.010, 0).quadraticCurveTo(-0.001, 0.0064, 0.010, 0.0006)
		.quadraticCurveTo(0.002, -0.0037, -0.010, 0)
	const iris = new THREE.Shape().absellipse(0, 0, 0.0031, 0.0027, 0, Math.PI * 2, false, 0)
	const lid = new THREE.Shape().moveTo(-0.0105, -0.0003).quadraticCurveTo(-0.002, 0.0072, 0.011, 0.001)
		.lineTo(0.010, 0.0003).quadraticCurveTo(-0.002, 0.0048, -0.0105, -0.0003)
	const brow = new THREE.Shape().moveTo(-0.009, -0.0008).quadraticCurveTo(-0.001, 0.0036, 0.009, 0.0008)
		.lineTo(0.008, -0.0007).quadraticCurveTo(0, 0.0011, -0.009, -0.0008)
	for (const side of [-1, 1]) {
		const x = side * 0.0175, tilt = -side * 0.08
		parts.push([patch(white, x, 0.059, 0.0007, tilt), 0xd8cabe, 0, 0, 0],
			[patch(iris, x + 0.0004, 0.0597, 0.0011, tilt), flight ? 0x262b32 : 0x504541, 0, 0, 0],
			[patch(lid, x, 0.059, 0.0015, tilt), 0x503938, 0, 0, 0],
			[patch(brow, x, 0.0672, 0.0008, tilt), flight ? 0x49302a : hair, 0, 0, 0],
			[oval(0.006, 0.011, 0.007), skin, side * w, 0.048, 0.001])
	}
	if (flight) {
		const reflection = new THREE.Shape().absellipse(0, 0, 0.00075, 0.00075, 0, Math.PI * 2, false, 0)
		for (const side of [-1, 1]) parts.push([patch(reflection, side * 0.0175, 0.0607, 0.0016, 0), 0xfaf3cc, 0, 0, 0])
		if (officer) return assembly([...parts, ...flightHelmet(officer)])
		if (style === "bob") {
			for (const side of [-1, 1]) parts.push(
				[sections([[-0.003, 0.001, 0.003, -0.026], [0.018, 0.01, 0.017, -0.022],
					[0.062, 0.011, 0.02, -0.019], [0.09, 0.006, 0.013, -0.012]]), hair, side * 0.038, 0, 0],
				[sections([[0.003, 0.003, 0.001, 0.026], [0.02, 0.017, 0.019, 0.016],
					[0.064, 0.014, 0.02, 0.012], [0.089, 0.007, 0.014, 0.013]]), hair, side * 0.036, 0, 0])
			for (let i = -2; i <= 2; i++) {
				const edge = 0.068 + 0.003 * Math.cos(4 * i)
				parts.push([sections([[edge, 0.0005, 0.001, -0.044], [0.076, 0.01, 0.006, -0.043],
					[0.089, 0.012, 0.012, -0.036], [0.106, 0.007, 0.008, -0.016]])
					.rotateZ(0.14 + 0.06 * i), i % 2 ? 0x723e32 : hair, 0.011 + 0.018 * i, 0, 0.003 * i * i])
			}
		}
	}
	if (style === "knot") parts.push([oval(0.026, 0.025, 0.026), hair, 0, 0.079, 0.052],
		[oval(0.017, 0.006, 0.013), 0x85604d, 0, 0.061, 0.044])
	const ear = w + (style === "bob" ? 0.011 : 0.003)
	parts.push([oval(0.007, 0.014, 0.014), trim, ear, 0.054, 0.002],
		[box(0.004, 0.004, 0.043), trim, ear + 0.003, 0.043, -0.020, -0.27],
		[oval(0.005, 0.004, 0.006), boots, ear + 0.002, 0.037, -0.040])
	if (flight) {
		const radius = ear + 0.005, rise = style === "quiff" ? 0.067 : 0.059
		parts.push([new THREE.TorusGeometry(radius, 0.0032, 5, 16, Math.PI).scale(1, rise / radius, 1.7), boots, 0, 0.054, 0.003])
		for (const sign of [-1, 1]) parts.push(
			[oval(0.011, 0.021, 0.019), trim, sign * ear, 0.054, 0.003],
			[oval(0.006, 0.015, 0.015), 0xe3824d, sign * (ear + 0.008), 0.054, 0.003])
	}
	return assembly(parts)
}

function makeUniform(fitted: boolean, flight: boolean, officer?: Officer) {
	const shoulder = fitted ? 0.077 : 0.088
	const cloth = officer ? overcoat[officer] : flight ? flightSuit : coat
	const parts: Part[] = [
		[sections([[0, 0.064, 0.047], [0.020, 0.073, 0.050], [0.067, fitted ? 0.057 : 0.071, 0.042],
			[0.125, shoulder - 0.005, 0.054], [0.150, shoulder, 0.050], [0.173, 0.042, 0.035]]), cloth, 0, 0, 0],
		[sections([[0, 0.038, 0.035], [0.026, 0.030, 0.030]]), trim, 0, 0.163, 0],
		[sections([[0, 0.075, 0.052], [0.012, fitted ? 0.070 : 0.074, 0.050]]), trim, 0, 0.026, 0],
		[box(0.019, 0.010, 0.004), 0xb0a689, 0, 0.032, -0.052],
		[box(0.031, 0.012, 0.006), 0x58616a, -0.026, 0.114, -0.050],
		[box(0.017, 0.003, 0.004), 0xdbb982, -0.027, 0.117, -0.054],
		[new THREE.CylinderGeometry(1, 1, 0.006, 8, 1, true, -0.68, 1.36)
			.scale(shoulder - 0.003, 1, 0.055), 0x7a8586, 0, 0.129, 0],
	]
	if (officer) {
		const hem = officer === "lead" ? -0.054 : -0.124
		parts.push(
			[sections([[hem, 0.09, 0.069, 0.007], [hem + 0.023, 0.088, 0.065, 0.005],
				[-0.003, 0.077, 0.055], [0.026, 0.075, 0.05]]), cloth, 0, 0, 0],
			[sections([[0.147, 0.069, 0.053], [0.171, 0.055, 0.049],
				[0.183, 0.049, 0.044]]), trim, 0, 0, 0],
			[box(0.006, 0.120, 0.015), trim, 0, 0.094, -0.048],
			[box(0.012, 0.008, 0.004), 0xc2a982, 0, 0.135, -0.057],
			[box(0.024, 0.014, 0.006), boots, 0, 0.134, 0.055],
			[box(0.017, 0.003, 0.004), 0xe6954f, 0, 0.134, 0.058])
	}
	for (const s of [-1, 1]) {
		if (!officer) parts.push([box(0.019, 0.032, 0.009).rotateZ(s * (fitted ? 0.54 : 0.30)), 0xdadad0, s * 0.019, 0.157, -0.036])
		parts.push([box(0.035, 0.010, 0.044).rotateZ(-s * 0.26), piping, s * (shoulder - 0.018), 0.157, 0])
		// Flight restraints follow the torso when a seated operator leans to work.
		if (officer) {
			parts.push([box(0.011, 0.045, 0.012).rotateZ(-s * 0.24).rotateY(-s * 0.38), trim, s * 0.044, 0.13, -0.042],
				[box(0.025, 0.018, 0.006), boots, s * 0.045, 0.074, -0.035],
				[box(0.027, 0.009, 0.006), trim, s * 0.045, 0.08, -0.038],
				[box(0.011, 0.101, 0.006).rotateZ(-s * 0.22), trim, s * 0.036, 0.084, 0.045],
				[box(0.015, 0.013, 0.005), 0xc1af89, s * 0.036, 0.084, 0.051])
		} else if (flight) parts.push(
			[box(0.019, 0.133, 0.013).rotateZ(-s * 0.29), boots, s * 0.031, 0.098, -0.043],
			[box(0.015, 0.09, 0.006).rotateZ(-s * 0.29), 0xcb723c, s * 0.036, 0.114, -0.052],
			[box(0.024, 0.016, 0.008).rotateZ(-s * 0.29), 0xc3c6bc, s * 0.027, 0.084, -0.055])
	}
	return assembly(parts)
}

function makeOperator(style: Haircut, skin: number, hair: number, flight: boolean, officer?: Officer) {
	const fitted = style === "knot" || style === "bob"
	const sleeveColor = officer ? overcoat[officer] : flight ? flightSuit : coat
	const w = fitted ? 0.041 : 0.045
	const sleeve: Part[] = [
		[sections([[-0.105, 0.020, 0.022], [-0.041, 0.025, 0.028], [-0.006, 0.029, 0.030], [0.013, 0.018, 0.021]]), sleeveColor, 0, 0, -0.010, 0.20],
		[oval(0.022, 0.022, 0.022), sleeveColor, 0, -0.103, -0.030],
		[new THREE.CylinderGeometry(0.020, 0.016, 0.098, 8), sleeveColor, 0, -0.119, -0.072, 1.18],
		[new THREE.CylinderGeometry(0.017, 0.016, 0.016, 8), trim, 0, -0.134, -0.116, 1.18],
		[oval(0.017, 0.012, flight ? 0.015 : 0.021), officer ? boots : skin, 0, -0.138, -0.135],
	]
	if (flight) {
		sleeve.push([new THREE.CylinderGeometry(0.026, 0.027, 0.016, 12), trim, 0, -0.03, -0.015, 0.20],
			[new THREE.CylinderGeometry(0.027, 0.027, 0.004, 12), 0xdda14a, 0, -0.028, -0.015, 0.20],
			[oval(0.0055, 0.006, 0.012).rotateY(-0.52), officer ? boots : skin, 0.014, -0.143, -0.135])
		if (officer) sleeve.push([new THREE.CylinderGeometry(0.020, 0.020, 0.006, 12), 0xefe3bc, 0, -0.127, -0.097, 1.18])
		for (let i = 0; i < 4; i++) {
			const length = i === 0 || i === 3 ? 0.01 : 0.013
			sleeve.push([oval(0.0038, 0.0047, length), officer ? boots : skin, 0.0075 * (i - 1.5), -0.142, -0.149, -0.46])
		}
	}
	return { fitted, officer, head: makeHead(style, w, skin, hair, flight, officer), sleeve: assembly(sleeve),
		coat: officer ? makeUniform(fitted, true, officer) : undefined }
}

type Stop = readonly [x: number, z: number]
type Activity = "observe" | "operate" | "report" | "listen"

interface Figure {
	duty: Duty
	officer?: Officer
	task: LoopPhase
	post: THREE.Group
	person: THREE.Group
	torso: THREE.Mesh
	head: THREE.Mesh
	left: THREE.Mesh
	right: THREE.Mesh
	legs: THREE.Mesh[]
	yaw: number
	route: readonly Stop[]
	stop: number
	direction: -1 | 0 | 1
	activity: Activity
	pose: Activity | "walking"
	partner?: Figure
	remaining: number
	clock: number
	tempo: number
	stride: number
	pace: number
}

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo)
const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const onDuty = (f: Figure, phase: LoopPhase) => f.task === phase || (phase === "end_turn" && f.task !== "tool")
// Relative to the leaning torso, this puts the underside of the palm on the keycaps.
const seatedArmPitch = 0.47
const helmArmPitch = 0.63 // The yoke is higher than the surrounding keybeds.

export class CommandCrew {
	private readonly orders: Record<CrewGroup, CrewTask> = { watch: "auto", chart: "auto", service: "auto", console: "auto" }
	private readonly figures: Figure[] = []
	private readonly material: THREE.MeshToonMaterial
	private readonly watchUniform: THREE.MeshToonMaterial
	private readonly chartUniform: THREE.MeshToonMaterial
	private readonly footprint = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2).scale(0.15, 1, 0.085)
	private readonly contact = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })

	private readonly operators
	private readonly officers
	private readonly jackets
	// The hip is the pivot, so a planted boot stays on the deck as its partner swings.
	private readonly standingLeg = assembly([
		[sections([[-0.148, 0.022, 0.025], [-0.129, 0.024, 0.026], [-0.105, 0.027, 0.029, -0.002],
			[-0.085, 0.026, 0.031, -0.005], [-0.068, 0.028, 0.032], [-0.025, 0.033, 0.035], [0.006, 0.034, 0.036]]), trim, 0, 0, 0],
		...footwear(0, -0.201, 0),
	])
	private readonly seatedLegs = assembly([-1, 1].flatMap((side): Part[] => [
		[sections([[-0.117, 0.026, 0.024, -0.255], [-0.089, 0.030, 0.028, -0.258],
			[-0.037, 0.034, 0.030, -0.260], [0.029, 0.035, 0.033, -0.263]]).rotateX(Math.PI / 2), trim, side * 0.048, 0, 0],
		[sections([[0.088, 0.022, 0.024], [0.12, 0.023, 0.026], [0.175, 0.027, 0.029],
			[0.22, 0.027, 0.031, -0.004], [0.257, 0.028, 0.030]]), trim, side * 0.048, 0, -0.105],
		...footwear(side * 0.048, 0.035, -0.118),
	]))

	constructor(toonMap: THREE.DataTexture, private readonly wardrobe: "command" | "flight" = "command") {
		const flight = wardrobe === "flight"
		this.operators = [
			makeOperator("knot", 0xc38c70, 0x3b2e35, flight), makeOperator("crop", 0xba8267, 0x302c30, flight),
			makeOperator("bob", 0xe0af8c, flight ? 0x945340 : 0x754737, flight), makeOperator("quiff", 0xd3a17d, 0x464958, flight),
		]
		this.officers = flight ? [makeOperator("knot", 0xd9a57b, 0x302526, true, "lead"),
			makeOperator("crop", 0xb87e5e, 0x29242b, true, "deputy")] : []
		this.jackets = { fitted: makeUniform(true, flight), straight: makeUniform(false, flight) }
		this.material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonMap })
		this.watchUniform = this.material.clone()
		this.watchUniform.color.setHex(flight ? 0xffffff : 0xbcb2b6)
		this.chartUniform = this.material.clone()
		this.chartUniform.color.setHex(0xb6cfc9)
		const shade = new Float32Array(this.footprint.getAttribute("position").count * 4)
		shade[3] = 0.26 // The center darkens the deck, the outer vertices are transparent.
		this.footprint.setAttribute("color", new THREE.BufferAttribute(shade, 4))
	}

	post(parent: THREE.Group, x: number, floor: number, z: number, yaw: number, duty: Duty, task: LoopPhase, patrol: readonly Stop[] = []): void {
		// The editable post carries the entire patrol. Animation runs in its local space.
		const post = new THREE.Group()
		const number = this.figures.filter(f => f.duty === duty).length + 1
		const operator = this.officers.length && duty === "watch" ? this.officers[(number - 1) % this.officers.length]
			: this.operators[this.figures.length % this.operators.length]
		post.name = `crew-${duty}-${number}`
		post.position.set(x, floor, z)
		parent.add(post)
		const person = new THREE.Group()
		post.add(person)
		person.rotation.y = yaw
		const seated = duty === "console" || (this.wardrobe === "flight" && duty !== "watch")
		const legs: THREE.Mesh[] = []
		if (seated) {
			person.add(new THREE.Mesh(this.seatedLegs, this.material))
		} else {
			const shadow = new THREE.Mesh(this.footprint, this.contact)
			shadow.position.y = 0.002
			person.add(shadow)
			for (const side of [-1, 1]) {
				const leg = new THREE.Mesh(this.standingLeg, this.material)
				leg.position.set(side * 0.043, 0.201, 0)
				if (this.wardrobe === "flight") leg.rotation.y = -side * 0.12
				person.add(leg)
				legs.push(leg)
			}
		}
		const uniform = duty === "watch" ? this.watchUniform : duty === "chart" ? this.chartUniform : this.material
		const torso = new THREE.Mesh(operator.coat ?? (operator.fitted ? this.jackets.fitted : this.jackets.straight), uniform)
		torso.position.y = seated ? 0.264 : 0.202
		person.add(torso)
		const head = new THREE.Mesh(operator.head, this.material)
		head.position.y = 0.185
		if (operator.officer === "deputy") {
			// Same helmet size, shorter reach over the aft keyboard.
			person.scale.setScalar(0.85)
			head.scale.setScalar(1.14)
		}
		const left = new THREE.Mesh(operator.sleeve, this.material)
		const right = new THREE.Mesh(operator.sleeve, this.material)
		if (this.wardrobe === "flight") right.scale.x = -1
		const shoulder = operator.fitted ? 0.072 : 0.082
		left.position.set(-shoulder, 0.147, 0)
		right.position.set(shoulder, 0.147, 0)
		if (seated) {
			torso.rotation.x = -0.18
			head.rotation.x = 0.10
			left.rotation.x = right.rotation.x = duty === "chart" ? helmArmPitch : seatedArmPitch
		} else {
			head.rotation.x = operator.officer === "lead" ? -0.20 : operator.officer ? -0.09 : duty === "chart" ? -0.18 : 0
			left.rotation.x = right.rotation.x = duty === "watch" ? -0.42 : 0.28
			if (operator.coat) {
				left.rotation.z = -0.17
				right.rotation.z = 0.17
			}
		}
		torso.add(head, left, right)
		const route: Stop[] = [[0, 0], ...patrol.map(([px, pz]): Stop => [px - x, pz - z])]
		this.figures.push({
			duty, task, officer: operator.officer, post, person, torso, head, left, right, legs, yaw, route, stop: 0, direction: 0,
			activity: duty === "watch" ? "observe" : "operate", pose: duty === "watch" ? "observe" : "operate", remaining: between(0.6, 3.7),
			clock: between(0, 20), tempo: between(0.85, 1.2), stride: 0, pace: 0,
		})
	}

	private chooseActivity(f: Figure, phase: LoopPhase): void {
		f.partner = undefined
		f.remaining = between(2.0, 5.2)
		if (f.stop > 0 || (f.route.length > 1 && Math.random() < 0.43)) {
			f.direction = f.stop > 0 ? -1 : 1
			f.stop += f.direction
			return
		}

		if (f.duty !== "service" && Math.random() < 0.32) {
			// A seated operator can exchange a few words without getting up. Technicians on
			// opposite sides of a cabinet use their instruments rather than looking through it.
			let nearest: Figure | undefined
			let distance = 2.1
			for (const peer of this.figures) {
				if (peer === f || peer.post.parent !== f.post.parent || peer.direction || peer.stop !== 0 || onDuty(peer, phase) || peer.partner || this.orders[peer.duty] !== "auto") continue
				const d = peer.post.position.distanceTo(f.post.position)
				if (d < distance) { nearest = peer; distance = d }
			}
			if (nearest) {
				f.partner = nearest
				nearest.partner = f
				f.activity = "report"
				nearest.activity = "listen"
				nearest.remaining = f.remaining + 0.35
				return
			}
		}
		if (f.duty === "watch") f.activity = Math.random() < 0.75 ? "observe" : "report"
		else f.activity = Math.random() < 0.40 ? "observe" : "operate"
	}

	private walk(f: Figure, dt: number): number {
		const [x, z] = f.route[f.stop]
		const pos = f.person.position
		const dx = x - pos.x, dz = z - pos.z
		const distance = Math.hypot(dx, dz)
		const turn = distance ? angleDifference(Math.atan2(-dx, -dz), f.person.rotation.y) : 0
		f.person.rotation.y += THREE.MathUtils.clamp(turn, -dt * 3.8, dt * 3.8)
		const travel = Math.min(distance, dt * 0.52 * f.tempo * Math.max(0, Math.cos(turn)))
		if (distance > 0) { pos.x += dx / distance * travel; pos.z += dz / distance * travel }
		f.stride += travel * 16
		if (distance - travel < 0.002) {
			pos.x = x
			pos.z = z
			const next = f.stop + f.direction
			if (next >= 0 && next < f.route.length) f.stop = next
			else {
				f.direction = 0
				f.activity = f.stop !== 0 || f.duty === "watch" ? "observe" : "operate"
				f.remaining = between(2.3, 4.8)
			}
		}
		return travel / dt
	}

	assign(group: CrewGroup | "all", task: CrewTask, phase: LoopPhase, alert: boolean, reducedMotion: boolean): void {
		for (const duty of CREW_GROUPS) if (group === "all" || group === duty) this.orders[duty] = task
		for (const f of this.figures) {
			if (group !== "all" && group !== f.duty) continue
			f.partner = undefined
			// A recalled operator still has to reach their worktop. Reduced motion shows the
			// same arrival as one static pose, using the original seat/standing attachment.
			if (reducedMotion && task !== "auto") {
				const [x, z] = f.route[0]
				f.person.position.x = x; f.person.position.z = z
				f.person.rotation.y = f.yaw
				f.stop = f.direction = f.pace = 0
			}
		}
		this.update(0, phase, alert, group)
	}

	read(): CrewReading[] {
		return CREW_GROUPS.map(group => {
			const people = this.figures.filter(f => f.duty === group)
			const count = (pose: Figure["pose"]) => people.filter(f => f.pose === pose).length
			return { group, task: this.orders[group], count: people.length, working: count("operate"),
				reporting: count("report"), observing: count("observe") + count("listen"), walking: count("walking") }
		})
	}

	update(dt: number, phase: LoopPhase, alert: boolean, applyGroup?: CrewGroup | "all"): void {
		if (dt <= 0 && !applyGroup) return
		const blend = applyGroup ? 1 : 1 - Math.exp(-dt * 5)
		for (const f of this.figures) {
			if (applyGroup && applyGroup !== "all" && f.duty !== applyGroup) continue
			const order = this.orders[f.duty]
			const called = alert || order !== "auto" || onDuty(f, phase)
			if (called) {
				f.partner = undefined
				// Retrace the same aisle from the current point, including any corners.
				if (f.direction >= 0 && f.stop > 0) { f.direction = -1; f.stop-- }
			} else if (!f.direction && (f.remaining -= dt) <= 0) this.chooseActivity(f, phase)

			const speed = f.direction ? (dt > 0 ? this.walk(f, dt) : f.pace * 0.6) : 0
			f.pace += (speed / 0.6 - f.pace) * blend
			f.clock += dt * f.tempo
			const t = f.clock, seated = !f.legs.length
			const atControls = !f.direction && f.stop === 0 && Math.abs(angleDifference(f.yaw, f.person.rotation.y)) < 0.45
			const duty = alert ? "report" : order !== "auto" ? order : called && f.duty === "watch" ? "report" : called ? "operate" : f.activity
			const activity = !atControls && (called || duty === "operate") ? "observe" : duty
			f.pose = f.direction ? "walking" : activity
			const peer = f.partner?.partner === f ? f.partner : undefined
			const glance = activity !== "observe" ? 0.12 : f.officer ? 0.18 : 0.60
			let look = Math.sin(t * 0.72) * glance
			let facing = f.yaw
			if (peer) {
				const dx = peer.post.position.x - f.post.position.x, dz = peer.post.position.z - f.post.position.z
				const yaw = Math.atan2(-dx, -dz) - f.post.rotation.y
				const reach = seated ? 0.23 : 0.65
				facing += THREE.MathUtils.clamp(angleDifference(yaw, f.yaw), -reach, reach)
				look = THREE.MathUtils.clamp(angleDifference(yaw, facing), -0.91, 0.91)
			}
			if (!f.direction) {
				const turn = angleDifference(facing, f.person.rotation.y) * blend
				f.person.rotation.y += THREE.MathUtils.clamp(turn, -dt * 3.8, dt * 3.8)
			}
			const working = activity === "operate", speaking = activity === "report"
			const nod = Math.sin(t * (activity === "listen" ? 2.8 : 1.25))
			const helm = seated && f.duty === "chart"
			const panelReach = f.officer === "deputy" ? 1 : 0.72
			const workingArms = helm ? helmArmPitch : seated ? seatedArmPitch : f.officer ? panelReach : 0.28
			const reach = seated || f.officer ? (called ? 0.032 : 0.025) : (called ? 0.36 : 0.20)
			const restingArms = helm ? 0.49 : seated ? 0.30 : f.officer ? panelReach - 0.09 : -0.42
			const swing = Math.sin(f.stride) * f.pace
			const rest = 1 - Math.min(1, f.pace)
			f.head.rotation.y += (look * rest - f.head.rotation.y) * blend
			let pitch = working && seated ? 0.10 : working && f.duty === "chart" ? -0.21 : f.duty === "service" ? 0.11 : 0
			if (f.officer) pitch = (f.officer === "deputy" ? -0.08 : -0.11) + (working ? 0.10 : 0)
			f.head.rotation.x += ((pitch + nod * 0.065) * rest - f.head.rotation.x) * blend
			const lean = working ? -0.18 : f.officer === "lead" ? -0.14 : -0.035
			f.torso.rotation.x += (lean * rest - f.torso.rotation.x) * blend
			f.torso.rotation.y += (look * 0.18 * rest - f.torso.rotation.y) * blend
			const left = (working ? workingArms + Math.sin(t * 4.3) * reach : restingArms) * rest + swing * 0.47
			const right = (speaking ? 0.74 + nod * 0.21 : working ? workingArms + Math.sin(t * 5.4) * reach : restingArms) * rest - swing * 0.47
			f.left.rotation.x += (left - f.left.rotation.x) * blend
			f.right.rotation.x += (right - f.right.rotation.x) * blend
			if (f.legs.length) {
				for (const [i, leg] of f.legs.entries()) {
					const side = i === 0 ? -1 : 1
					const angle = swing * side * 0.48
					const lift = Math.max(0, side * Math.cos(f.stride)) * f.pace * 0.028
					leg.rotation.x = angle
					// Height of the rotated boot's lowest corner. Only the swing foot lifts.
					leg.position.y = 0.201 * Math.cos(angle) - 0.014 * Math.sin(angle) + 0.0535 * Math.abs(Math.sin(angle)) + lift
				}
				f.torso.position.y = 0.202 + Math.abs(swing) * 0.009
			}
		}
	}

	dispose(): void {
		for (const operator of [...this.operators, ...this.officers]) { operator.head.dispose(); operator.sleeve.dispose(); operator.coat?.dispose() }
		for (const geometry of [this.jackets.fitted, this.jackets.straight, this.standingLeg, this.seatedLegs, this.footprint]) geometry.dispose()
		this.material.dispose()
		this.watchUniform.dispose()
		this.chartUniform.dispose()
		this.contact.dispose()
		this.figures.length = 0
	}
}
