import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

// Elliptical cross-sections follow the bent limbs and the cut of the clothes.
type Ring = [y: number, width: number, depth: number, x?: number, z?: number]
export function profile(...rings: Ring[]) {
	const g = new THREE.CylinderGeometry(1, 1, 1, 12, rings.length - 1)
	const p = g.attributes.position
	for (let i = 0; i < p.count; i++) {
		const [y, w, d, x = 0, z = 0] = rings[Math.round((p.getY(i) + 0.5) * (rings.length - 1))]
		p.setXYZ(i, x + w * p.getX(i), y, z + d * p.getZ(i))
	}
	g.computeVertexNormals()
	return g
}

export function buildStaff(variant: number) {
	const clothes = variant % 2 === 0 ? 0x353534 : 0xb5ad98
	const slacks = variant < 2 ? 0x252731 : 0x37302b
	const skin = [0xb08169, 0x774b3b, 0x965f4a, 0xc09075][variant]
	const hair = 0x211b19, leather = 0x1b1816, tie = 0x4b1f20
	const shoulder = variant === 2 ? 0.171 : 0.192
	const pieces: THREE.BufferGeometry[] = []
	const oval = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 10, 8).scale(x, y, z)
	function add(g: THREE.BufferGeometry, paint: number) {
		const c = new THREE.Color(paint)
		const colors = new Float32Array(g.attributes.position.count * 3)
		for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
		g.setAttribute("color", new THREE.BufferAttribute(colors, 3))
		pieces.push(g)
	}

	add(profile([0.86, 0.13, 0.102], [0.91, 0.162, 0.129], [1.03, 0.15, 0.107]), slacks)
	add(profile([1.006, 0.156, 0.112], [1.045, 0.155, 0.113]), leather)
	add(profile([variant % 2 ? 1.04 : 0.87, 0.173, 0.133], [1.07, 0.16, 0.119],
		[1.18, 0.15, 0.112], [1.34, shoulder, 0.128, 0, 0.017], [1.44, shoulder + 0.018, 0.11, 0, 0.02],
		[1.493, shoulder - 0.025, 0.088, 0, 0.028], [1.53, 0.064, 0.069, 0, 0.039]), clothes)
	add(profile([1.47, 0.059, 0.06, 0, 0.05], [1.612, 0.056, 0.055, 0, 0.09]), skin)
	add(profile([1.457, 0.083, 0.085, 0, 0.042], [1.532, 0.079, 0.073, 0, 0.05]), 0xc7c4ad)
	add(profile([1.075, 0.003, 0.006, 0.02, 0.14], [1.11, 0.033, 0.007, 0.021, 0.14],
		[1.34, 0.022, 0.008, 0, 0.146], [1.45, 0.014, 0.012, 0, 0.131], [1.491, 0.027, 0.009, 0, 0.123]), tie)

	function head(g: THREE.BufferGeometry, color: number) {
		add(g.rotateX(0.72 + variant * 0.09).rotateZ(variant % 2 ? 0.21 : -0.1).translate(0, 1.612, 0.116), color)
	}
	head(profile([-0.111, 0.029, 0.04, 0, 0.049], [-0.074, 0.071, 0.073, 0, 0.02],
		[0.005, 0.082, 0.103], [0.069, 0.071, 0.091], [0.104, 0.047, 0.062], [0.116, 0.01, 0.02]), skin)
	head(oval(0.015, 0.029, 0.019).translate(0, -0.02, 0.098), skin)
	if (variant !== 1) {
		head(oval(0.091, 0.079, 0.119).translate(0, 0.051, -0.005), hair)
		head(oval(0.086, 0.087, 0.063).translate(0, 0, -0.051), hair)
		if (variant === 2) add(oval(0.105, 0.152, 0.064).translate(0.011, 1.55, 0.009), hair)
	}

	for (const s of [-1, 1]) {
		const bent = s === (variant % 2 ? 1 : -1)
		const ankle = s * (bent ? 0.156 : 0.098), heel = bent ? -0.14 : -0.016
		const lift = bent ? 0.07 : 0, knee = bent ? 0.105 : 0.046
		add(profile([0.16 + lift, 0.063, 0.071, ankle, heel], [0.203 + lift, 0.066, 0.074, ankle, heel + 0.012],
			[0.415, 0.064, 0.077, ankle, heel * 0.4 + 0.016], [0.58, 0.067, 0.075, s * 0.113, knee],
			[0.65, 0.069, 0.079, s * 0.11, knee - 0.015], [0.916, 0.088, 0.11, s * 0.08]), slacks)
		add(oval(0.052, 0.065, 0.135).rotateX(0.86).translate(ankle, 0.116 + lift, heel + 0.046), leather)

		const elbow = s * (0.256 + 0.012 * variant), wrist = s * (bent ? 0.35 : 0.285)
		const trail = bent ? 0.069 : -0.084
		add(profile([0.917, 0.04, 0.043, wrist, trail], [1.102, 0.053, 0.055, elbow, trail - 0.036],
			[1.165, 0.051, 0.056, elbow, trail - 0.056], [1.38, 0.059, 0.071, s * (shoulder + 0.01), 0.006],
			[1.446, 0.055, 0.069, s * shoulder, 0.02], [1.487, 0.022, 0.047, s * (shoulder - 0.021), 0.023]), clothes)
		add(profile([0.894, 0.036, 0.04, wrist, trail], [0.925, 0.036, 0.04, wrist, trail]), 0xb5ad98)
		add(profile([0.743, 0.009, 0.014, wrist - s * 0.021, trail], [0.774, 0.017, 0.034, wrist, trail],
			[0.836, 0.025, 0.043, wrist, trail], [0.904, 0.024, 0.032, wrist, trail]), skin)
		add(oval(0.012, 0.036, 0.013).translate(wrist - s * 0.02, 0.834, trail + 0.034), skin)
	}
	const body = mergeGeometries(pieces)
	for (const g of pieces) g.dispose()
	body.computeBoundingBox()
	const { min, max } = body.boundingBox!
	const scale = 1.74 / (max.y - min.y)
	body.translate(0, -min.y, 0).scale(scale, scale, scale)
	return new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.89 }))
}
