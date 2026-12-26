import * as THREE from "three"
import type { Vec3 } from "./CommandStage"
import { Casting } from "./casting"

const steel = 0x475763, bone = 0xd4c6a7, dark = 0x1a2231, rubber = 0x111422, inset = 0x283340
const orange = 0xcf4625, ochre = 0xf6a83d, nickel = 0x86979b
const V = (v: Vec3) => new THREE.Vector3(...v)
const TAU = Math.PI * 2

export class WunderRig extends Casting {
	// An octagonal hydraulic casing with clipped shoulders and a dark seam.
	link(a: Vec3, b: Vec3, r: number, color: number) {
		const axis = V(b).sub(V(a)).normalize()
		const right = new THREE.Vector3(1, 0, 0)
		const up = new THREE.Vector3().crossVectors(right, axis).normalize()
		right.crossVectors(axis, up)
		const point = (t: number, x = 0, y = 0) => V(a).lerp(V(b), t)
			.addScaledVector(right, x * r).addScaledVector(up, y * r).toArray()
		const sections = [
			[0, 1, steel], [0.1, 1, dark], [0.13, 0.9, color], [0.19, 1.18, color], [0.24, 1.18, dark],
			[0.253, 1.18, color], [0.68, 1.02, dark], [0.699, 1.02, color], [0.77, 1, orange],
			[0.81, 1, dark], [0.84, 1, nickel], [0.85, 0.8, nickel], [0.94, 0.8, dark], [1, 1, dark],
		]
		for (let i = 0; i < sections.length - 1; i++) {
			const [t, radius, paint] = sections[i], [t1, end] = sections[i + 1]
			this.rod(point(t), point(t1), r * radius, paint, r * end, 8)
		}
		for (const side of [-1, 1]) {
			const rail = (t: number) => point(t, side * 1.2, 0.18)
			this.rod(rail(0.12), rail(0.89), r * 0.17, dark)
			this.rod(rail(0.21), rail(0.54), r * 0.19, inset)
			this.rod(rail(0.54), rail(0.59), r * 0.225, ochre)
			this.rod(rail(0.59), rail(0.79), r * 0.12, nickel)
			for (const t of [0.21, 0.79]) this.rod(point(t, side * 0.87), rail(t), r * 0.24, steel)
		}
	}
	pin([x, y, z]: Vec3, r: number) {
		for (const s of [-1, 1]) {
			const drum = (a: number, b: number, radius: number, paint: number) =>
				this.rod([x + s * a * r, y, z], [x + s * b * r, y, z], radius * r, paint, radius * r, 16)
			drum(0, 0.68, 1, dark)
			drum(0.68, 0.81, 0.94, steel)
			drum(0.81, 0.87, 0.72, rubber)
			drum(0.87, 0.89, 0.55, ochre)
			drum(0.89, 0.93, 0.42, inset)
			drum(0.93, 0.97, 0.22, nickel)
			for (let j = 0; j < 8; j++) {
				const point = (d: number): Vec3 => [x + s * r * d, y + r * 0.825 * Math.sin(j * TAU / 8), z + r * 0.825 * Math.cos(j * TAU / 8)]
				this.rod(point(0.81), point(0.84), r * 0.058, dark, r * 0.058, 6)
			}
		}
	}
}

export const seatPlan: [number, number, number, number][] = [
	[0, 3.68, 2.5, 0], [0.962, 3.68, 3.575, 0],
	[-1.77, 2.02, 0.68, -0.34], [1.77, 2.02, 0.68, 0.34],
	[-3.76, 1.02, -1.74, -0.41], [3.76, 1.02, -1.74, 0.41],
	[-2.47, 0.46, -4.25, -0.28], [2.47, 0.46, -4.25, 0.28],
	[0, -0.31, -6.63, 0],
]

// All nine stations plug into the same armoured stalk. Cable runs droop
// underneath the elbow, leaving an unobstructed arc in front of each operator.
export function buildArm(index: number, ramp: THREE.Texture) {
	const [x, y, z, yaw] = seatPlan[index]
	const side = Math.sign(x), row = Math.floor(index / 2)
	const body = new WunderRig()
	// The officers' catwalk rides on a pair of under-slung outriggers.
	// The other seven arms plug directly into the seat back couplings.
	if (row === 0) {
		const root: Vec3 = [x, y - 0.97, 5.25], knee: Vec3 = [x, y - 0.59, z - 0.74]
		body.link(root, knee, 0.225, steel)
		body.pin(root, 0.32)
		body.pin(knee, 0.27)
		body.box([x, y - 0.28, z + 0.32], [0.43, 0.24, 2.55], inset)
		body.box([x, y - 0.42, z + 0.35], [0.34, 0.064, 2.38], nickel)
		for (const dx of [-0.08, 0.08]) {
			const u = x + dx
			body.cable([[u, y - 0.77, z - 0.54], [u, y - 1.28, z + 0.24],
				[u, y - 1.36, z + 1.44], [u, y - 1.19, 5.47]], 0.063, dx < 0 ? rubber : orange)
		}
		return body.finish("arm-" + (index + 1), ramp)
	}
	const socket: Vec3 = [x + Math.sin(yaw) * 0.65, y + 0.52, z + Math.cos(yaw) * 0.65]
	const mount: Vec3 = [side * 1.09, 2.96 - row * 1.31, row === 4 ? 4.39 : 5.25]
	const joint: Vec3 = [x * 0.91, y - 0.91, z + 1.98]
	const pivot: Vec3 = [socket[0], y + 0.52, socket[2] + 0.43]
	const r = row === 4 ? 0.26 : 0.211
	body.link(mount, joint, r, steel)
	body.link(joint, pivot, 0.174, bone)
	body.pin(joint, r * 1.45)
	body.pin(mount, 0.38)
	body.pin(pivot, 0.31)
	body.rod(socket, pivot, 0.245, inset)
	for (let i = -1; i <= 1; i++) {
		const end = x + i * 0.14, sag = 1.04 + i * 0.26
		body.cable([[mount[0] + i * 0.14, mount[1] - 0.09, mount[2]],
			[(mount[0] + joint[0]) / 2 + i * 0.15, (mount[1] + joint[1]) / 2 - sag, (mount[2] + joint[2]) / 2],
			[joint[0] + i * 0.14, joint[1] - 0.44, joint[2]], [end, joint[1] - 0.22, z + 0.56],
			[end, y - 0.09, z + 0.29]], i === 0 ? 0.10 : 0.055, i === 1 ? orange : rubber)
	}
	return body.finish("arm-" + (index + 1), ramp)
}

export function buildSpine(ramp: THREE.Texture) {
	const spine = new Casting()
	const column = (low: number, high: number, r: number, c: number, top = r) =>
		spine.rod([0, low, 5.78], [0, high, 5.78], r, c, top, 16)
	column(-12.6, -4, 2.26, dark, 1.62)
	column(-5.1, -4.2, 2.06, orange, 1.93)
	column(-4.2, 3.58, 1.36, inset)
	column(3.58, 3.98, 1.47, steel, 1.21)
	column(3.98, 4.12, 1.13, orange)
	column(4.12, 4.17, 1.03, dark)
	column(4.17, 4.20, 0.81, nickel)
	column(4.20, 4.22, 0.76, steel)
	column(4.22, 4.25, 0.51, dark)
	column(4.25, 4.29, 0.38, inset)
	for (let i = 0; i < 32; i++) {
		const a = i * TAU / 32
		spine.box([0.91 * Math.sin(a), 4.17, 5.78 + 0.91 * Math.cos(a)],
			[0.09, 0.034, 0.16], i % 4 === 0 ? ochre : steel, [0, a, 0], false)
	}
	for (let i = -2; i <= 2; i++) spine.box([0.11 * i, 4.29, 5.78], [0.056, 0.01, 0.38], rubber)
	for (let i = 0; i < 6; i++) {
		const y = 3.35 - i * 1.31
		column(y, y + 0.1, 1.58, nickel)
		column(y - 0.2, y, 1.52, dark)
		column(y - 0.26, y - 0.2, 1.54, i === 0 ? ochre : orange)
		for (let j = 0; j < 12; j++) {
			const a = j * TAU / 12
			const center = (d: number, h: number): Vec3 => [Math.sin(a) * d, h, 5.78 + Math.cos(a) * d]
			spine.box(center(1.36, y - 0.74), [0.63, 0.85, 0.19], j % 3 ? steel : inset, [0, a, 0])
			spine.box(center(1.46, y - 0.61), [0.44, 0.22, 0.025], dark, [0, a, 0], false)
			spine.box(center(1.48, y - 0.61), [0.29, 0.058, 0.022], j % 3 ? nickel : ochre, [0, a, 0], false)
		}
	}
	for (let j = 0; j < 22; j++) {
		const a = j * TAU / 22
		const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, 5.78 + Math.cos(a) * r]
		spine.cable([at(1.32, -2.68), at(2.08, -4), at(2.09, -7.26), at(2.34, -10.5)], 0.107, j % 3 ? rubber : orange)
	}
	for (const side of [-1, 1]) {
		spine.box([side * 0.99, -0.38, 7.33], [0.46, 7.36, 0.52], dark)
		for (let j = 0; j < 7; j++) {
			spine.box([side * 0.99, 2.93 - j, 7.37], [0.51, 0.64, 0.52], bone)
			spine.box([side * 0.99, 2.77 - j, 7.65], [0.45, 0.08, 0.035], orange)
		}
		for (let j = 0; j < 4; j++) {
			const x = side * (0.1 + j * 0.175)
			spine.cable([[x, 3.9, 6.2], [x, 3.46, 7.59], [x, -0.5, 7.68], [x, -4.75, 7.98]], 0.078, j === 1 ? orange : rubber)
		}
	}
	// Braided conduits between the lift head and the aft pressure seal.
	for (const s of [-1, 1]) {
		for (let i = 0; i < 4; i++) {
			const x = s * (0.72 + 0.22*i)
			spine.cable([[x, 2.83 - i * 0.37, 6.58], [x*1.45, 2.81 - i*0.35, 8.11],
				[x*1.48, 4.68 - i*0.39, 11.75 + i*.22], [x*1.68, 9.32, 12.3 + i*.28],
				[x*1.82, 13.9, 12.8 + i*.29]], i % 2 ? .114 : .087, i === 1 ? steel : rubber)
		}
	}
	const shaft = spine.finish("hirnstamm", ramp)
	shaft.scale.set(0.87, 1, 0.87)
	shaft.position.z = 5.78 + (shaft.position.z - 5.78) * shaft.scale.z
	return shaft
}
