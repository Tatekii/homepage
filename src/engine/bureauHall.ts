import * as THREE from "three"
import { Workshop, placard, type Finishes } from "./bureauMaterials"

const dark = 0x23252a, bronze = 0x896650, ash = 0x858681, pale = 0xcdcac1, warm = 0xd7c1a8

export function buildHall(paint: Finishes) {
	const walls = new Workshop(paint)
	const office = new Workshop(paint)
	const concrete = 0xb5b4ac, trim = 0x383738
	const signs = new THREE.Group()
	// Recessed, glazed offices on two continuous landings.
	for (const s of [-1, 1]) {
		const side = s * 10.15
		walls.box([side, 5.7, 1], [0.44, 11.5, 26], ash, "stone")
		walls.box([s * 8.7, 3.88, 1], [3.6, 0.6, 26], concrete, "stone")
		walls.box([s * 7.12, 4.51, 1], [0.44, 0.73, 26], 0x999891, "stone")
		walls.box([s * 7.12, 4.94, 1], [0.49, 0.13, 26], bronze, "wood")
		walls.box([s * 7.12, 5.175, 1], [0.085, 0.065, 26], trim, "steel")
		walls.box([s * 6.91, 4.18, 1], [0.069, 0.076, 26], dark, "steel")
		walls.box([s * 6.88, 3.65, 1], [0.052, 0.064, 26], dark, "steel")
		walls.box([s * 7.8, 8.56, 1], [2.86, 1.35, 26], concrete, "stone")
		for (let j = 0; j < 6; j++) {
			const z = -10 + 4 * j
			walls.box([s * 7.12, 5.056, z], [0.045, 0.21, 0.045], trim)
			walls.box([s * 8.46, 3.95, z], [0.89, 7.99, 0.88], 0xa7a7a2, "stone")
			walls.box([s * 6.895, 4.24, z], [0.034, 1.36, 0.024], trim, "steel")
			office.box([s * 7.09, 3.52, z + 1], [0.32, 0.12, 2.92], dark)
			office.box([s * 7.09, 3.46, z + 1], [0.21, 0.025, 2.8], (j + s) % 3 ? 0xafb7b3 : 0x616460, "unlit")
			walls.box([s * 9.92, 1.75, z + 1], [0.2, 3.7, 3.98], 0x945a3a, "wood")
			walls.box([s * 9.65, 6.01, z + 1], [0.34, 3.58, 3.96], 0x694031, "wood")
			for (const k of [-1, 0, 1]) {
				const lit = (j + k + s + 2) % 4 !== 0
				const dz = z + 1 + k * 1.25
				office.box([s * 9.43, 6.35, dz], [0.04, 2.28, 1.18], lit ? j % 3 ? 0x595b5c : 0x766451 : 0x12141a, "unlit")
				office.box([s * 9.34, 6.35, dz - 0.63], [0.15, 2.4, 0.065], trim, "steel")
				const drop = lit ? 8 + (j + k * s + 1) % 7 : 14
				for (let i = 0; i < drop; i++)
					office.box([s * 9.39, 7.37 - 0.15 * i, dz], [0.07, lit ? 0.047 : 0.115, 1.18], 0x232321)
			}
			office.box([s * 8.4, 7.81, z + 0.84], [0.18, 0.04, 2], j % 3 ? 0xd3d7d4 : 0x4c514c, "unlit")
			office.box([s * 8.35, 3.54, z], [0.23, 0.05, 2.9], 0xcabfa5, "unlit")
		}
		// Concrete retaining walls are interrupted by the impossible depth of the red passage.
		for (const z of [-11.5, 13.5]) {
			walls.box([s * 7.5, 5.5, z], [5, 11.4, 0.84], concrete, "stone")
			walls.box([s * 6.1, 1.78, z > 0 ? 12.99 : -10.99], [2.8, 3.76, 0.31], 0x925037, "wood")
			for (let i = 0; i < 5; i++)
				walls.box([s * 7.47, 2.12 * i, z > 0 ? 13.07 : -11.07], [5.1, 0.025, 0.06], dark)
		}
		walls.box([s * 6.15, 0.65, -8.12], [2.75, 1.34, 6.38], ash, "stone")
		walls.box([s * 5.43, 4.47, -9.45], [1.32, 9, 2.62], concrete, "stone")
		walls.box([s * 5.43, 4.09, -8.11], [1.29, 0.27, 0.13], dark)
		walls.box([s * 5.43, 4.09, -8.03], [1.17, 0.045, 0.05], 0xff4430, "unlit")
		// Stair handrails meet the raised concrete sill.
		for (const x of [3.57, 4.57]) {
			office.rod([s * x, 0.98, -3.92], [s * x, 2.32, -6.72], 0.047, bronze)
			office.rod([s * x, 2.32, -6.72], [s * x, 2.32, -8.84], 0.047, bronze)
			for (let i = 0; i < 3; i++) office.rod([s * x, i * 0.67, -3.92 - i * 1.4], [s * x, 0.98 + i * 0.67, -3.92 - i * 1.4], 0.03, dark)
			office.rod([s * x, 1.31, -8.84], [s * x, 2.32, -8.84], 0.03, dark)
		}
		for (let i = 0; i < 5; i++) {
			const z = 1.86 + i * 2.11
			walls.box([s * 6.81, 1.81, z], [0.3, 3.64, 0.32], trim, "steel")
			walls.box([s * 6.82, 0.49, z - 1.04], [0.19, 0.93, 2.03], 0x653c2f, "wood")
			const pane = z - 1.045
			office.box([s * 6.94, 2.19, pane], [0.022, 2.44, 2.01], (i + s) % 3 ? 0x3e4245 : 0x706154, "unlit")
			office.box([s * 6.75, 3.36, pane], [0.17, 0.108, 1.95], trim)
			office.box([s * 6.71, 0.97, pane], [0.28, 0.066, 1.99], bronze, "wood")
			for (let j = 0; j < 15; j++) office.box([s * 6.8, 1.12 + j * 0.146, pane], [0.105, 0.05, 1.92], 0x575854, "enamel", [0, 0, s * 0.37])
		}
	}
	// The narrow gallery carries the upper offices across the foot of the shaft.
	// Its soffit clears the landing and leaves a second, lower sightline into the corridor.
	walls.box([0, 3.94, -6.84], [14.1, 0.48, 1.96], concrete, "stone")
	walls.box([0, 3.71, -5.87], [13.84, 0.095, 0.09], trim, "steel")
	walls.box([0, 4.27, -5.93], [13.8, 0.18, 0.17], ash, "stone")
	for (const y of [4.53, 4.75, 4.98]) office.box([0, y, -5.93], [13.85, 0.025, 0.039], trim)
	office.box([0, 5.14, -5.93], [13.85, 0.084, 0.13], 0x613e2d, "wood")
	for (let i = -4; i <= 4; i++) {
		const x = i * 1.69
		office.box([x, 4.74, -5.93], [0.063, 0.79, 0.071], trim, "steel")
		walls.box([x, 3.94, -5.86], [0.018, 0.4, 0.019], trim)
		if (i % 2) {
			office.box([x, 3.63, -6.4], [1.24, 0.14, 0.3], dark)
			office.box([x, 3.566, -6.4], [1.07, 0.031, 0.22], 0xe0baa5, "unlit")
		}
	}
	// High coffered ceiling and overhead fittings.
	walls.box([0, 10.72, 1], [21, 0.5, 26], 0x444747, "stone")
	for (let i = -4; i <= 4; i++) walls.box([i * 2.1, 10.08, 1], [0.26, 1.05, 26], ash, "stone")
	for (let i = -5; i <= 6; i++) walls.box([0, 10.08, i * 2.1], [20, 1.05, 0.29], ash, "stone")
	for (let i = -4; i < 5; i++) for (let j = -3; j < 3; j++) {
		if ((i + 4) % 3 === 0 || j === 0 || j === -1) continue
		walls.box([(j + 0.5) * 2.1, 10.42, (i + 0.5) * 2.1], [1.82, 0.09, 1.78], 0x9ca8ab, "unlit")
	}
	walls.box([0, 9.71, -11.3], [12, 2.26, 2], concrete, "stone")
	walls.box([0, 0.62, -16.6], [10.05, 1.38, 20.1], 0x5a5151, "stone")
	walls.box([0, 1.311, -16.63], [3.96, 0.014, 20.14], 0x672125)
	for (let i = 0; i < 8; i++) {
		const z = -4.04 - i * 0.346
		walls.box([0, i * 0.164 + 0.081, z], [9.72, 0.165, 0.349], ash, "stone")
		walls.box([0, i * 0.164 + 0.165, z + 0.151], [9.75, 0.012, 0.059], 0xb29a7c, "steel")
		walls.box([0, i * 0.164 + 0.168, z], [3.96, 0.01, 0.345], 0x672125)
	}
	// Reverse view faces the walnut-lined lift lobby.
	walls.box([0, 6.84, 13.5], [11, 8.1, 1], concrete, "stone")
	walls.box([0, 1.63, 13.21], [10.12, 3.45, 0.65], 0x85442a, "wood")
	walls.box([0, 3.63, 12.47], [15, 0.36, 2], ash, "stone")
	walls.box([0, 3.425, 11.56], [14.98, 0.05, 0.16], dark)
	walls.box([0, 0.065, 12.828], [14.98, 0.13, 0.09], dark, "steel")
	// A strip of offices overlooks the lift lobby, recessed behind the concrete lintel.
	walls.box([0, 6.82, 12.83], [9.95, 2.52, 0.4], trim, "steel")
	walls.box([0, 5.46, 12.58], [10.44, 0.21, 0.98], concrete, "stone")
	for (let i = -4; i <= 4; i++) {
		const x = i * 1.081
		office.box([x, 6.82, 12.62], [1.04, 2.28, 0.048], i % 3 ? 0x5d645e : 0x181a1e, "unlit")
		for (let j = 0; j < (i % 3 ? 9 + Math.abs(i) : 14); j++)
			office.box([x, 7.86 - 0.15 * j, 12.54], [1.044, 0.074, 0.095], trim)
	}
	for (let i = -9; i <= 9; i++) walls.box([0.533 * i, 1.7, 12.88], [0.02, 3.32, 0.04], 0x362a24, "wood")
	office.box([0, 1.27, 12.82], [0.24, 0.53, 0.094], bronze, "steel")
	for (const y of [1.19, 1.35]) office.rod([0, y, 12.8], [0, y, 12.74], 0.044, y > 1.3 ? 0xffb353 : ash, "unlit")
	for (const s of [-1, 1]) {
		walls.box([s * 1.64, 1.26, 12.8], [2.02, 2.6, 0.24], dark)
		for (const t of [-1, 1]) walls.box([s * 1.64 + t * 0.427, 1.19, 12.58], [0.83, 2.39, 0.25], 0xb2a390, "steel")
		walls.box([s * 1.64, 2.69, 12.72], [0.26, 0.11, 0.09], 0xffcc75, "unlit")
		office.box([s * 1.64, 3.37, 12.45], [2.13, 0.16, 0.35], dark)
		office.box([s * 1.64, 3.28, 12.45], [2, 0.04, 0.24], 0xffefcf, "unlit")
		for (const t of [-1, 1]) walls.box([s * 1.64 + t * 0.92, 1.25, 12.55], [0.105, 2.52, 0.38], 0x847c6d, "steel")
		walls.box([s * 1.64, 2.46, 12.57], [1.88, 0.125, 0.37], 0x847c6d, "steel")
		walls.box([s * 1.64, 0.015, 12.47], [1.94, 0.03, 0.49], ash, "steel")
		walls.box([s * 3.91, 1.79, 12.77], [1.86, 1.48, 0.18], dark)
		for (let i = 0; i < 4; i++) walls.box([s * 3.91, 1.25 + i * 0.36, 12.671], [1.77, 0.025, 0.023], bronze, "steel")
		signs.add(placard(s > 0 ? "Research   ↑" : "Maintenance   ↑", 1.68, 0.28, [s * 3.91, 2.17, 12.652], Math.PI))
		signs.add(placard(s > 0 ? "Containment   ↑" : "Central Executive   ↑", 1.68, 0.28, [s * 3.91, 1.8, 12.652], Math.PI))
	}
	// Stopped institutional clock above the lift doors.
	office.add(new THREE.CylinderGeometry(0.61, 0.61, 0.18, 48).rotateX(Math.PI / 2).translate(0, 4.64, 12.93), trim, "steel")
	office.add(new THREE.CircleGeometry(0.54, 48).rotateY(Math.PI).translate(0, 4.64, 12.832), 0xd6caab, "enamel")
	for (let i = 0; i < 12; i++) {
		const a = Math.PI * i / 6
		office.box([Math.sin(a) * 0.46, 4.64 + Math.cos(a) * 0.46, 12.824],
			[i % 3 ? 0.031 : 0.052, 0.091, 0.012], dark, "enamel", [0, 0, -a])
	}
	office.rod([0, 4.64, 12.795], [0.25, 4.82, 12.795], 0.033, dark, "enamel")
	office.rod([0, 4.64, 12.77], [-0.37, 4.84, 12.77], 0.022, dark, "enamel")
	office.rod([0, 4.64, 12.827], [0, 4.64, 12.73], 0.058, 0x8b1b16)
	signs.add(placard("Executive Sector      ↑", 3.39, 0.51, [0, 4.99, 3.984], Math.PI))
	// A physical wayfinding sign, readable from the entrance and mezzanine.
	office.box([0, 4.99, 4.05], [3.43, 0.54, 0.12], 0x13191a)
	office.box([0, 5.29, 4.05], [3.46, 0.045, 0.14], 0xefeee4, "unlit")
	for (const x of [-1.51, 1.51]) office.rod([x, 5.23, 4.05], [x, 10.51, 4.05], 0.016, dark)
	signs.add(placard("Communications Dept.  ↑", 3.39, 0.51, [0, 4.99, 4.116]))
	signs.add(placard("←  Dead Letters", 2.15, 0.36, [-6.64, 2.94, 4.96], Math.PI / 2))
	signs.add(placard("Mail Room", 2.65, 0.62, [-6.63, 5.86, -10.95], 0, "transparent"))
	const root = walls.finish("atrium")
	root.add(office.finish("gallery"), signs)
	return root
}

export function buildCorridor(paint: Finishes) {
	const stone = new Workshop(paint)
	const rng = THREE.MathUtils.seededRandom
	rng(928)
	for (const s of [-1, 1]) {
		// The opening pinches inwards in irregular, stacked courses. Keep the centre clear
		// above the mezzanine so the hovering figures have a continuous backlight.
		for (let j = 0; j < 11; j++) {
			const z = -10.87 - 1.57 * j
			const width = 5.84 - j * 0.34
			for (let i = 0; i < 7; i++) {
				const x = width - rng() * 1.51
				const d = 1.62 + rng() * 3.8
				stone.box([s * (x + 1.86), 1.76 + 1.18 * i, z], [3.7, 1.175, d], i % 3 ? pale : ash, "stone")
				if (rng() > 0.6) stone.box([s * x, 1.82 + 1.18 * i, z], [0.74, 0.54, d * 0.86], warm, "stone")
				if (j < 7 && i >= 2 && i <= 5 && rng() < 0.44)
					stone.box([s * (x - 0.46), 1.67 + 1.18 * i, z], [1.14, 0.3, 2.93], ash, "stone")
			}
			for (let k = 0; k < 4; k++)
				stone.box([s * (k + 0.5) * 1.33, 10.05 - rng() * (k ? 1.42 : 0.43), z], [1.31, 2.3, 2.91], ash, "stone")
		}
		// Nested light baffles and staggered fins give the fissure parallax from the side.
		for (let i = 0; i < 9; i++) {
			const x = 0.17 + i * 0.097
			const z = -25.74 + i * 0.16
			const half = 1.66 + 2.01 * rng()
			stone.box([s * x, 5.06, z], [0.086, half * 2, 0.3], i < 2 ? 0xff7656 : 0xd91b16, "unlit")
			for (let j = 0; j < 3; j++) {
				stone.box([s * x, 2 + j * 2.26 + rng(), z + 0.24], [0.095, 0.46 + rng() * 1.64, 0.28],
					i < 3 ? 0xff5733 : 0x95171d, "unlit")
			}
		}
	}
	stone.box([0, 5, -26.45], [8, 9.5, 0.25], 0xe60a0f, "unlit")
	for (let i = -3; i <= 3; i++) {
		stone.box([i * 0.048, 5.08, -25.96], [0.045, 6.93 - Math.abs(i) * 0.51, 0.22],
			Math.abs(i) < 2 ? 0xfff2d7 : 0xffb199, "unlit")
	}
	return stone.finish("corridor")
}
