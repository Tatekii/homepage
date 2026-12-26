import * as THREE from "three"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import { Workshop, placard, type Finishes } from "./bureauMaterials"

const olive = 0x66706a, copper = 0xd68b32, iron = 0x373c3c, bone = 0xdbc59b
export function buildMail(paint: Finishes) {
	const bank = new Workshop(paint)
	const ports: THREE.Vector3[] = []
	const signs = new THREE.Group()
	for (const side of [-1, 1]) {
		const x = side * 4.97
		bank.box([x, 1.71, -2.65], [3.82, 3.42, 1.6], 0x4c4a47)
		bank.box([x, 1.64, -1.75], [3.8, 3.18, 0.27], olive)
		bank.box([x, 0.84, -1.21], [3.92, 0.13, 1.22], 0x8c4e27, "wood")
		bank.box([x, 0.73, -1.48], [3.71, 0.18, 1.36], iron)
		bank.box([x, 0.95, -0.89], [3.61, 0.08, 0.41], 0x333538)
		bank.box([x, 0.839, -0.596], [3.91, 0.031, 0.016], 0xab8550, "steel")
		// Accessible service doors, louvres and pull handles on the reverse face.
		for (let i = -1; i <= 1; i++) {
			const dx = x + i * 1.22
			bank.box([dx, 1.72, -3.46], [1.18, 3.14, 0.064], olive)
			for (let j = 0; j < 8; j++) bank.box([dx, 2.43 + j * 0.079, -3.509], [0.94, 0.041, 0.042], iron)
			bank.box([dx, 1.98, -3.5], [0.25, 0.16, 0.026], 0x927e60, "steel")
			bank.box([dx - 0.43, 1.32, -3.535], [0.035, 0.41, 0.102], 0x998778, "steel")
		}
		const face = x - side * 1.922
		bank.box([face, 1.79, -2.59], [0.036, 2.97, 1.36], 0x606662)
		for (let j = 0; j < 9; j++)
			bank.box([face - side * 0.021, 0.51 + j * 0.07, -2.59], [0.03, 0.035, 0.96], iron)
		bank.box([face - side * 0.04, 1.89, -2.54], [0.082, 0.66, 0.39], iron)
		bank.box([face - side * 0.086, 2.06, -2.54], [0.019, 0.048, 0.17], 0xffac60, "unlit")
		for (const dx of [-1.81, 1.81]) {
			bank.box([x + dx, 1.98, -1.6], [0.08, 2.97, 0.06], iron)
			bank.box([x + dx, 0.39, -0.79], [0.071, 0.77, 0.13], iron)
			bank.box([x + dx, 0.04, -0.79], [0.16, 0.08, 0.22], 0x26272a)
			bank.box([x + dx, 0.44, -1.21], [0.055, 0.071, 0.95], iron, "steel", [0.56, 0, 0])
		}
		const code = side < 0 ? "01" : "02"
		signs.add(placard("Pneumatic Dispatch       /  " + code, 3.6, 0.34, [x, 3.35, -0.886]))
		bank.box([x, 3.35, -1.27], [3.68, 0.4, 0.73], iron)
		bank.box([x, 3.128, -1.05], [3.53, 0.045, 0.16], 0xffe9c3, "unlit")
		// Rack supports tie the collared risers to the cabinet spine.
		for (const dx of [-1.63, 1.63]) bank.box([x + dx, 4.12, -1.716], [0.114, 1.54, 0.11], iron, "steel")
		for (const y of [3.63, 4.59]) bank.box([x, y, -1.653], [3.55, 0.15, 0.102], iron, "steel")
		for (let i = -4; i <= 4; i++) {
			const cx = x + i * 0.387
			// Air lines turn at the ceiling and converge into the service riser.
			const cy = 7.46 - side * i * 0.34, z = -2.22 + i * side * 0.14
			bank.bend([[cx, 3.39, -1.46], [cx, 4.15, -1.46], [cx, cy - 1.1, -1.46],
				[cx + side * 0.16, cy - 0.47, -1.47], [cx + side * 0.7, cy, -1.67], [cx + side * 1.63, cy + 0.05, z], [side * 9.84, cy + 0.05, z]], 0.144, i % 4 ? copper : 0x97805b)
			for (const y of [3.59, 4.52, Math.min(cy - 1.2, 5.63)]) {
				bank.rod([cx, y, -1.46], [cx, y + 0.092, -1.46], 0.166, iron)
				bank.rod([cx, y + 0.07, -1.46], [cx, y + 0.095, -1.46], 0.17, 0xb1a793)
				bank.box([cx, y + 0.042, -1.29], [0.053, 0.066, 0.039], 0x8e8778, "steel")
			}
			bank.box([cx, 4.06, -1.316], [0.128, 0.26, 0.02], 0x53483c)
			for (let j = 0; j <= (i + 4) % 3; j++)
				bank.box([cx, 4.13 - j * 0.068, -1.303], [0.087, 0.021, 0.009], bone)
			for (let j = 0; j < 5; j++) {
				// Carriers slide down the inclined bore into the locking collar.
				const y = 1.246 + 0.385 * j, open = (i * j + side) % 5 === 0
				const casing = (start: number, end: number, r: number, c: number) =>
					bank.rod([cx, y + start * 0.39, -1.067 - start], [cx, y + end * 0.39, -1.067 - end], r, c)
				casing(0.54, 0.045, 0.151, j === 2 && i === side ? 0xb92e19 : 0x7d8580)
				casing(0.45, 0.41, 0.165, iron)
				casing(0.175, 0.118, 0.158, iron)
				casing(0.093, 0.024, 0.174, 0xb6b3a3)
				casing(0.033, 0.017, 0.146, 0x17191b)
				if (open) continue
				casing(0.026, -0.011, 0.128, 0x535b5b)
				bank.box([cx, y, -1.042], [0.158, 0.058, 0.026], iron, "steel", [0.37, 0, 0])
				bank.box([cx, y - 0.005, -1.026], [0.137, 0.039, 0.012], bone, "enamel", [0.37, 0, 0])
				bank.box([cx, y - 0.098, -1.069], [0.106, 0.034, 0.074], 0xaba896, "steel")
				ports.push(new THREE.Vector3(cx, y + 0.067, -1.017))
			}
			for (let j = 0; j < 4; j++) bank.box([cx + j * 0.076 - 0.12, 1.004, -0.882], [0.06, 0.024, 0.094], j === 0 ? 0x952115 : bone)
		}
	}
	// The messenger canisters have rubber sealing rings at both ends. One has
	// rolled out of its tray and lodged against the foot of the other cabinet.
	for (const [x, z, yaw, color] of [[-4.12, -0.12, -0.54, 0xa1341e], [5.02, 0.43, 0.76, olive]]) {
		const p = (d: number): [number, number, number] => [x + Math.cos(yaw) * d, 0.139, z + Math.sin(yaw) * d]
		bank.rod(p(-0.29), p(0.29), 0.114, color, "enamel")
		for (const s of [-1, 1]) {
			bank.rod(p(0.207 * s), p(0.284 * s), 0.13, 0xabaca3)
			bank.rod(p(0.219 * s), p(0.254 * s), 0.139, 0x232628, "enamel")
			bank.rod(p(0.285 * s), p(0.304 * s), 0.075, iron)
		}
		bank.box([x, 0.253, z], [0.21, 0.009, 0.064], bone, "enamel", [0, -yaw, 0])
	}
	// Brass-framed sorting trolley beside the incoming rack.
	const cart = -6.05
	for (const side of [-1, 1]) {
		const x = cart + 0.426 * side
		for (const z of [0.07, 0.68]) {
			bank.rod([x - 0.02, 0.073, z], [x + 0.02, 0.073, z], 0.072, 0x232628, "enamel")
			bank.rod([x, 0.074, z], [x, 1.02, z], 0.03, 0xaf945e)
		}
		bank.rod([x, 1.017, 0.065], [x, 1.017, 0.69], 0.031, iron)
	}
	for (const y of [0.185, 0.678]) {
		bank.box([cart, y, 0.375], [0.875, 0.061, 0.65], olive)
		for (const z of [0.07, 0.68]) bank.box([cart, y + 0.121, z], [0.856, 0.205, 0.038], 0x53605b)
	}
	for (let i = 0; i < 12; i++) {
		const x = cart - 0.345 + i * 0.057
		bank.box([x, 0.863 + Math.sin(i) * 0.024, 0.356], [0.052, 0.32, 0.46], i % 4 ? 0xc2a273 : 0x8c5735)
		bank.box([x, 1.026 + Math.sin(i) * 0.024, 0.24 + i % 3 * 0.094], [0.014, 0.031, 0.096], bone)
	}
	const tubes = bank.finish("tubes")
	const indicators = new THREE.InstancedMesh(new THREE.BoxGeometry(0.057, 0.031, 0.026), new THREE.MeshBasicMaterial(), ports.length)
	ports.forEach((v, i) => indicators.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v)))
	tubes.add(signs, indicators)
	return { tubes, indicators }
}

// On boot the two banks track the model transfer and sandbox probes.
// Once armed they count incoming messages and tool events respectively.
export function updateDispatch(lamps: THREE.InstancedMesh, snap: TraceSnapshot, active: number) {
	const { gate } = snap, mid = lamps.count / 2
	const incoming = gate.armed ? snap.contextCount : Math.floor(mid * gate.model.progress / 100)
	const routed = gate.armed ? snap.events.length : gate.sandbox === "ready" ? 2 : gate.probe ? 1 : 0
	const color = new THREE.Color()
	for (let i = 0; i < lamps.count; i++) {
		const lit = i < mid ? i < incoming : i - mid < routed
		lamps.setColorAt(i, color.setHex(lit ? active : 0x62251b))
	}
	lamps.instanceColor!.needsUpdate = true
}

export function buildPlinth(paint: Finishes) {
	const plinth = new Workshop(paint)
	plinth.box([0, 0.035, 0], [0.77, 0.07, 0.63], iron)
	plinth.box([0, 0.46, 0], [0.56, 0.83, 0.48], 0x744634, "wood")
	for (let i = -5; i <= 5; i++) plinth.box([i * 0.051, 0.46, 0.245], [0.022, 0.77, 0.028], 0x452719, "wood")
	plinth.box([0, 0.88, 0], [0.87, 0.051, 0.64], 0xa98a53, "steel")
	plinth.box([0, 0.925, 0], [0.91, 0.06, 0.68], 0x86462a, "wood")
	plinth.box([0, 0.957, 0], [0.77, 0.006, 0.526], 0x2c2522)
	const root = plinth.finish("lectern")
	root.position.z = 8.05
	root.add(placard("HOTLINE", 0.35, 0.08, [0, 0.741, 0.264]))
	return root
}
