import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { Workshop, type Finishes } from "./bureauMaterials"

export function buildArchives(paint: Finishes): THREE.Group {
	const files = new Workshop(paint)
	const steel = 0xaba999, paper = 0xddd4b7, dark = 0x292e30, card = [0xbc9b69, 0xb5a586, 0x89684a, 0x896653]
	const leaves: number[] = [], colors: number[] = [], indices: number[] = []
	for (const side of [-1, 1]) {
		for (let i = 0; i < 10; i++) {
			const z = 1.92 + i * 0.706 + (i >= 5 ? 1.19 : 0)
			const enamel = [0x646a5f, 0x77776b, 0x546064, 0x676f6d][(i + 1 + side) % 4]
			files.box([side * 5.8, 0.06, z], [0.8, 0.12, 0.64], dark)
			files.box([side * 5.8, 0.588, z], [0.88, 0.984, 0.696], enamel)
			files.box([side * 5.35, 0.59, z], [0.023, 0.94, 0.66], dark)
			files.box([side * 5.8, 1.098, z], [0.94, 0.036, 0.705], 0x856247, "wood")
			for (let j = 0; j < 3; j++) {
				const y = 0.275 + j * 0.313
				const pull = i === 5 + 2 * side && j === (side > 0 ? 2 : 1) ? 0.38 : 0
				const x = 5.328 - pull
				if (pull) {
					for (const s of [-1, 1]) files.box([side * (x + pull / 2), y - 0.045, z + s * 0.296], [pull, 0.194, 0.02], enamel)
					for (let k = 0; k < 9; k++) {
						const tab = side * (x + 0.038 + k * 0.04)
						files.box([tab, y, z], [0.038, 0.255, 0.56], k % 2 ? paper : card[k % 4])
						files.box([tab, y + 0.137, z + (k % 3 - 1) * 0.178], [0.008, 0.025, 0.14], card[k % 4])
					}
				}
				files.box([side * x, y, z], [0.038, 0.302, 0.644], enamel)
				files.box([side * (x - 0.024), y + 0.067, z], [0.012, 0.069, 0.16], steel, "steel")
				files.box([side * (x - 0.032), y + 0.067, z], [0.006, 0.049, 0.136], (i + j) % 6 ? paper : 0xb9815b)
				for (const t of [-1, 1]) files.box([side * (x - 0.044), y - 0.009, z + t * 0.083], [0.056, 0.028, 0.018], steel, "steel")
				files.box([side * (x - 0.07), y - 0.009, z], [0.014, 0.029, 0.19], steel, "steel")
			}
			const stock = (i + side + 1) % 5
			if (stock < 2) for (let k = 0; k <= stock; k++) {
				const x = side * (5.79 + k * 0.042), y = 1.258 + k * 0.298
				files.box([x, y, z], [0.52, 0.284, 0.416], card[(i + k) % 4])
				files.box([x, y + 0.133, z], [0.54, 0.046, 0.438], 0xb29976)
				files.box([x - side * 0.261, y, z], [0.004, 0.099, 0.24], paper)
				files.box([x - side * 0.265, y + 0.015, z], [0.006, 0.03, 0.117], dark)
			}
			if (stock === 3) for (let k = 0; k < 6; k++) {
				const x = side * (5.61 + 0.058 * Math.cos(k)), y = 1.13 + k * 0.032
				const yaw = Math.sin(i + 2 * k) * 0.21
				files.box([x, y, z], [0.342, 0.028, 0.27], paper, "enamel", [0, yaw, 0])
				files.box([x, y + 0.016, z], [0.36, 0.005, 0.289], card[k % 4], "enamel", [0, yaw, 0])
			}
			// Indexed cloth binders between bent-steel bookends.
			if (stock === 2) {
				for (const end of [-1, 1]) files.box([side * 5.77, 1.23, z + end * 0.246], [0.237, 0.231, 0.009], dark)
				for (let k = 0; k < 7; k++) {
					const dz = z - 0.207 + k * 0.069
					const cloth = (k + i) % 3 === 0 ? 0x873a27 : side > 0 ? 0x885635 : 0x3f5851
					files.box([side * 5.74, 1.278, dz], [0.272, 0.324, 0.062], cloth)
					files.box([side * 5.74, 1.441, dz], [0.255, 0.004, 0.052], paper)
					files.box([side * 5.602, 1.342, dz], [0.005, 0.114, 0.044], paper)
					files.box([side * 5.602, 1.194, dz], [0.005, 0.018, 0.036], steel, "steel")
				}
			}
		}

		// Broad, folded leaves spiral around three stems at each end of the files.
		const x = side * 5.6, z = 10.65
		files.rod([x, 0, z], [x, 0.433, z], 0.255, 0x846453, "enamel")
		files.rod([x, 0.4, z], [x, 0.46, z], 0.287, 0xa28269, "enamel")
		files.rod([x, 0.46, z], [x, 0.462, z], 0.242, dark, "enamel")
		for (const stem of [-1, 0, 1]) {
			const h = 1.42 - Math.abs(stem) * 0.4
			files.rod([x, 0.46, z], [x + stem * 0.23, 0.46 + h, z], 0.014, 0x54452f)
			for (let n = 0; n < 11; n++) {
				const a = n * 2.4 + stem * 1.6 + side, t = 0.24 + n * 0.076
				const first = leaves.length / 3
				for (let j = 0; j <= 6; j++) {
					const u = j / 6, length = u * (0.5 - t * 0.118)
					for (const k of [-1, 0, 1]) {
						const w = k * 0.095 * Math.sin(Math.PI * u)
						const rise = u * (0.58 - 0.72 * u + 0.28 * t) + Math.abs(w) * 0.34
						leaves.push(x + stem * 0.23 * t + length * Math.cos(a) - w * Math.sin(a), 0.46 + t * h + rise,
							z + length * Math.sin(a) + w * Math.cos(a))
						const green = new THREE.Color(n % 3 ? 0x476540 : 0x6a8048).multiplyScalar(0.54 + u * 0.53 + (k ? 0 : 0.28))
						colors.push(green.r, green.g, green.b)
						if (j && k > -1) {
							const p = first + j * 3 + k + 1
							indices.push(p - 4, p - 3, p, p - 4, p, p - 1)
						}
					}
				}
			}
		}
	}
	const root = files.finish("archive")
	const foliage = new THREE.BufferGeometry()
	foliage.setAttribute("position", new THREE.Float32BufferAttribute(leaves, 3))
	foliage.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
	foliage.setIndex(indices)
	foliage.computeVertexNormals()
	const wax = paint.steel.clone()
	wax.side = THREE.DoubleSide
	const plants = new THREE.Mesh(foliage, wax)
	plants.castShadow = plants.receiveShadow = true
	root.add(plants)
	return root
}

export function buildChairs(paint: Finishes): THREE.Group {
	const frame = new Workshop(paint)
	const chrome = 0xb1b2a7, rubber = 0x242525
	for (let i = 0; i < 5; i++) {
		const a = Math.PI * (1 + i * 0.4), x = 0.275 * Math.cos(a), z = 0.275 * Math.sin(a)
		frame.rod([0, 0.148, 0], [x, 0.105, z], 0.022, chrome)
		frame.rod([x, 0.102, z], [x, 0.033, z], 0.012, chrome)
		frame.rod([x - 0.015, 0.036, z], [x + 0.015, 0.036, z], 0.036, rubber, "enamel")
	}
	frame.rod([0, 0.096, 0], [0, 0.287, 0], 0.049, rubber, "enamel")
	frame.rod([0, 0.277, 0], [0, 0.414, 0], 0.032, chrome)
	frame.box([0, 0.398, 0], [0.422, 0.04, 0.425], rubber)
	frame.box([0, 0.384, 0.17], [0.07, 0.025, 0.29], chrome, "steel")
	frame.box([0, 0.603, 0.305], [0.07, 0.467, 0.023], chrome, "steel", [0.065, 0, 0])
	const pads = [new RoundedBoxGeometry(0.548, 0.117, 0.509, 3, 0.055).translate(0, 0.467, 0)]
	const back = new RoundedBoxGeometry(0.516, 0.293, 0.103, 3, 0.05)
	const p = back.attributes.position
	for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.95 * p.getX(i) ** 2)
	back.computeVertexNormals()
	pads.push(back.rotateX(0.118).translate(0, 0.793, 0.267))
	for (const s of [-1, 1]) {
		const x = 0.283 * s
		for (const z of [-0.116, 0.124]) {
			frame.rod([s * 0.185, 0.403, z], [x, 0.403, z], 0.013, chrome)
			frame.rod([x, 0.403, z], [x, 0.653, z], 0.013, chrome)
		}
		pads.push(new RoundedBoxGeometry(0.062, 0.047, 0.36, 2, 0.021).translate(x, 0.66, 0))
	}
	const chair = frame.finish("")
	const vinyl = new THREE.MeshPhongMaterial({ color: 0x28413b, specular: 0x646562, shininess: 25 })
	chair.add(new THREE.Mesh(mergeGeometries(pads), vinyl))
	for (const pad of pads) pad.dispose()

	// The fallen chair rests on the caster and padded arm closest to the floor.
	const places = [[-4.08, 7.52, -0.76, 0], [4.012, 7.394, 0.59, 0], [-2.929, 3.57, 0.41, 1.531], [3.319, 3.66, -0.44, 0]]
	const transforms = places.map(([x, z, yaw, roll]) => {
		chair.rotation.set(0, yaw, roll, "YXZ")
		const bounds = new THREE.Box3().setFromObject(chair, true)
		return chair.matrix.clone().setPosition(x, -bounds.min.y, z)
	})
	const root = new THREE.Group()
	root.name = "chairs"
	for (const part of chair.children) {
		if (!(part instanceof THREE.Mesh)) continue
		const batch = new THREE.InstancedMesh(part.geometry, part.material, transforms.length)
		transforms.forEach((matrix, i) => batch.setMatrixAt(i, matrix))
		batch.castShadow = batch.receiveShadow = true
		root.add(batch)
	}
	return root
}
