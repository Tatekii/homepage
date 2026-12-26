import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { Workshop, placard, type Finishes } from "./bureauMaterials"

const yellow = 0xffa812, black = 0x171717, zinc = 0x787875, trim = 0xb6af99

// Tapered glasshouse. Tint the upper panes with the reflected sky and leave
// the lower edge dark where the parcel shelf sits behind the rear window.
function glazing(car: Workshop) {
	const glass = new THREE.BoxGeometry(2, 1, 2, 12, 6, 12)
	const { position } = glass.attributes
	const color = new THREE.Color(), sky = new THREE.Color(0x607683)
	for (let i = 0; i < position.count; i++) {
		const t = position.getY(i) + 0.5, x = position.getX(i), z = position.getZ(i)
		position.setXYZ(i, x * (0.883 - t * 0.136), 0.934 + 0.5 * t,
			0.186 + 0.047 * t + z * (1.46 - 0.553 * t + 0.036 * (1 - x * x)))
	}
	glass.computeVertexNormals()
	car.add(glass, black, "steel")
	for (let i = 0; i < position.count; i++) {
		const x = position.getX(i), h = position.getY(i) - 0.934
		color.setHex(0x161e23).lerp(sky, Math.max(0, h * 2 - 0.22))
		if (Math.abs(x + h * 0.3) > 0.42) color.multiplyScalar(0.33)
		glass.attributes.color.setXYZ(i, color.r, color.g, color.b)
	}
}

export function taxi(paint: Finishes) {
	const car = new Workshop(paint)
	car.box([0, 0.42, 0], [1.78, 0.33, 4.54], black)
	car.add(new RoundedBoxGeometry(1.925, 0.62, 4.76, 3, 0.16).translate(0, 0.653, 0), yellow, "steel")
	car.add(new RoundedBoxGeometry(1.82, 0.135, 1.2, 2, 0.064).rotateX(-0.078).translate(0, 0.9, -1.68), yellow, "steel")
	car.add(new RoundedBoxGeometry(1.83, 0.22, 1.02, 2, 0.1).translate(0, 0.91, 1.808), yellow, "steel")
	glazing(car)
	car.add(new RoundedBoxGeometry(1.566, 0.147, 1.97, 2, 0.073).translate(0, 1.461, 0.227), yellow, "steel")
	car.box([0, 1.552, 0.22], [0.817, 0.05, 0.316], black)
	car.add(new RoundedBoxGeometry(0.76, 0.205, 0.26, 1, 0.035).translate(0, 1.676, 0.22), 0xffce6e, "unlit")
	car.rod([0.55, 1.02, 1.96], [0.55, 1.785, 2.14], 0.01, black)
	for (let i = 1; i <= 5; i++) car.box([0, 0.96 + i * 0.069, 1.66 - i * 0.069], [1.46, 0.006, 0.014], 0x524333)
	car.box([0, 1.057, 1.562], [0.365, 0.045, 0.029], 0xff3510, "unlit")
	car.box([0, 0.733, -2.377], [0.74, 0.23, 0.048], black)
	for (let i = -4; i <= 4; i++) car.box([i * 0.075, 0.734, -2.405], [0.019, 0.19, 0.018], zinc)
	for (const s of [-1, 1]) {
		car.add(new RoundedBoxGeometry(1.922, 0.153, 0.26, 1, 0.052).translate(0, 0.461, s * 2.302), black, "steel")
		car.box([0, 0.5, s * 2.437], [1.804, 0.029, 0.014], trim)
		car.box([0, 0.412, s * 2.433], [1.78, 0.022, 0.011], 0x493d37)
		car.box([s * 0.93, 1.027, -0.979], [0.32, 0.114, 0.141], black)
		car.box([s * 0.976, 1.028, -0.903], [0.185, 0.09, 0.012], 0x718589, "steel")
		car.rod([s * 0.87, 0.955, -1.28], [s * 0.732, 1.449, -0.67], 0.046, yellow)
		car.rod([s * 0.873, 0.97, 1.66], [s * 0.729, 1.432, 1.14], 0.077, yellow)
		for (const z of [0.104, 0.998])
			car.box([s * 0.815, 1.195, z], [0.047, 0.52, z > 0.2 ? 0.055 : 0.127], black, "steel", [0, 0, s * 0.265])
		car.box([s * 0.889, 0.954, 0.192], [0.035, 0.025, 2.814], trim)
		for (const z of [-1.008, 0.084, 1.062]) {
			car.box([s * 0.964, 0.661, z], [0.009, 0.452, 0.013], 0x63381b)
			if (z > 0) car.box([s * 0.97, 0.861, z - 0.137], [0.038, 0.046, 0.178], zinc)
		}
		car.box([s * 0.965, 0.474, 0], [0.01, 0.084, 2.195], black)
		for (let i = 0; i < 52; i++)
			car.box([s * 0.966, i % 2 ? 0.736 : 0.815, (i - 25.5) * 0.079], [0.011, 0.079, 0.079], black)
		for (const j of [-1, 1]) {
			car.box([s * 0.627, 0.745, j * 2.363], [0.534, 0.178, 0.051], black)
			for (let i = 0; i < 3; i++) {
				const x = s * (0.463 + i * 0.165)
				car.box([x, 0.755, j * 2.398], [0.156, 0.126, 0.028], i === 2 ? 0xfb8211 : j > 0 ? 0xcc1c0e : 0xffefd0, "unlit")
				car.box([x, 0.762, j * 2.417], [0.121, 0.038, 0.013], j > 0 ? 0xff4224 : 0xfff5d9, "unlit")
			}
			const z = j * 1.51
			for (const [d, r, col] of [[0.968, 0.349, 0x151317], [0.99, 0.349, black], [1.0, 0.217, zinc], [1.011, 0.135, black], [1.022, 0.099, trim]])
				car.rod([0.762 * s, 0.351, z], [s * d, 0.351, z], r, col)
			for (let i = 0; i < 8; i++) {
				const a = i * Math.PI / 4
				car.box([s, 0.351 + 0.174 * Math.cos(a), z + 0.174 * Math.sin(a)], [0.017, 0.034, 0.071], black, "steel", [a, 0, 0])
			}
		}
	}
	car.box([0, 0.908, 2.349], [1.64, 0.044, 0.094], zinc)
	car.box([0, 0.699, 2.39], [0.584, 0.253, 0.019], black)
	car.box([0, 0.822, 2.406], [0.49, 0.023, 0.051], trim)
	car.box([0, 0.951, 2.322], [0.118, 0.076, 0.036], black)
	const vehicle = car.finish("cab")
	vehicle.add(placard("  4N • 7K21", 0.46, 0.176, [0, 0.707, 2.408], 0, "#8a4719"))
	vehicle.add(placard("   TAXI", 0.457, 0.134, [0, 1.677, 0.353]))
	return vehicle
}

function streetFurniture(street: Workshop, side: number) {
	const x = 8.54 * side
	for (const z of [-33, -8, 6]) {
		// Black cast-iron hydrants, capped branch and pentagonal operating nut.
		for (const [a, b, r, tone] of [[0.144, 0.256, 0.223, black], [0.25, 0.91, 0.151, 0x262624],
			[0.79, 0.865, 0.203, zinc], [0.865, 0.964, 0.17, trim], [1.03, 1.103, 0.05, black]])
			street.rod([x, a, z], [x, b, z], r, tone)
		street.add(new THREE.SphereGeometry(0.17, 10, 6).translate(x, 0.905, z), trim, "steel")
		street.rod([x, 0.591, z - 0.21], [x, 0.591, z + 0.21], 0.092, black)
		street.rod([x, 0.57, z], [x - side * 0.239, 0.57, z], 0.109, black)
		street.rod([x - side * 0.207, 0.57, z], [x - side * 0.279, 0.57, z], 0.123, zinc)
		const drain = 7.59 * side
		street.box([drain, 0.008, z], [0.512, 0.015, 0.91], black)
		for (let j = -5; j <= 5; j++) street.box([drain, 0.019, z + j * 0.073], [0.49, 0.015, 0.028], zinc)
	}

	// Banks of newspaper boxes with separate coin slots and glazed front doors.
	for (const [i, tone] of [0xb1842f, 0x344755, 0x943b25].entries()) {
		const z = (side > 0 ? -2.65 : -30.2) + 0.71 * i
		street.box([x, 0.733, z], [0.497, 1.175, 0.615], tone)
		street.box([x, 1.333, z], [0.526, 0.061, 0.644], tone)
		street.box([x - side * 0.255, 0.847, z], [0.028, 0.56, 0.517], black)
		street.box([x - side * 0.274, 0.852, z], [0.016, 0.414, 0.388], 0x988e76)
		street.box([x - side * 0.285, 0.926, z], [0.018, 0.156, 0.29], 0x4d4b43)
		street.box([x - side * 0.276, 1.221, z + 0.131], [0.058, 0.109, 0.184], zinc)
	}
	for (const z of [-38, -10, 2]) {
		const pole = x + side * 0.27
		street.rod([pole, 0.146, z], [pole, 3.22, z], 0.031, zinc)
		street.box([pole, 2.788, z + 0.039], [0.536, 0.82, 0.025], 0xeee1bd)
		for (const y of [3.105, 2.663, 2.551]) street.box([pole, y, z + 0.058], [0.47, 0.045, 0.024], 0x932318)
		street.add(new THREE.TorusGeometry(0.138, 0.016, 4, 16).translate(pole, 2.899, z + 0.061), 0x9e1911, "enamel")
		street.box([pole, 2.899, z + 0.066], [0.032, 0.299, 0.027], 0x9e1911, "enamel", [0, 0, 0.72])
	}
}

export function buildCrossing(paint: Finishes) {
	const street = new Workshop(paint), signs = new THREE.Group()
	for (const s of [-1, 1]) {
		streetFurniture(street, s)
		for (let i = -23; i < 37; i++) {
			const z = i * 3
			if (z < -12 && z > -28) continue
			street.box([s * 10, 0.064, z], [4, 0.16, 2.98], 0x92837b, "stone")
			street.box([s * 8, 0.074, z], [0.29, 0.181, 2.98], 0xbbbaab, "stone")
			if (i % 4 || z === -12) continue
			const x = s * 8.71
			street.rod([x, 0.13, z], [x, 7.75, z], 0.071, zinc)
			street.rod([x, 0.15, z], [x, 0.64, z], 0.177, black)
			street.bend([[x, 7, z], [x, 7.69, z], [s * 8, 8.37, z], [s * 6.45, 8.8, z], [s * 5.65, 8.81, z]], 0.061, zinc)
			street.box([s * 5.63, 8.73, z], [1.13, 0.2, 0.45], black)
			street.box([s * 5.63, 8.615, z], [0.94, 0.04, 0.38], 0xffdfb7, "unlit")
		}
		for (const z of [-12, -28]) {
			const x = s * 8.04
			street.rod([x, 0, z], [x, 6.36, z], 0.084, yellow)
			street.rod([x, 0.14, z], [x, 1.24, z], 0.141, 0x403a32)
			street.box([x + s * 0.327, 1.206, z], [0.614, 1.31, 0.493], 0x5e6563)
			for (let j = 0; j < 5; j++) street.box([x + s * 0.321, 1.61 - j * 0.061, z + 0.253], [0.393, 0.023, 0.035], black)
			const box = x + s * 0.401
			street.box([box, 2.921, z], [0.712, 0.731, 0.519], yellow)
			street.box([box, 2.921, z + 0.249], [0.637, 0.655, 0.133], black)
			street.box([box, 3.29, z + 0.138], [0.735, 0.068, 0.585], black)
			street.box([box, 2.86, z + 0.318], [0.212, 0.216, 0.015], 0xe94716, "unlit")
			for (let j = -1; j < 3; j++) street.box([box + j * 0.053 - 0.026, 3, z + 0.318], [0.036, 0.171 - Math.abs(j) * 0.03, 0.015], 0xff5f11, "unlit")
			street.box([box - 0.114, 2.887, z + 0.318], [0.04, 0.149, 0.014], 0xff5f11, "unlit", [0, 0, 0.52])
			street.rod([x, 5.52, z], [s * 4.48, 5.52, z], 0.067, yellow)
			street.rod([x, 6.19, z], [s * 4.48, 5.52, z], 0.026, zinc)
			for (const u of [x, s * 4.58]) {
				street.box([u, 4.95, z], [0.46, 1.21, 0.41], yellow)
				street.box([u, 4.95, z + 0.223], [0.405, 1.15, 0.09], black)
				for (let i = 0; i < 3; i++) {
					const y = 5.31 - i * 0.36
					street.rod([u, y, z + 0.24], [u, y, z + 0.295], 0.13, i ? 0x382e25 : 0xff3307, i ? "steel" : "unlit")
					street.box([u, y + 0.135, z + 0.387], [0.31, 0.04, 0.31], black)
				}
			}
			signs.add(placard(z === -12 ? "W  34 ST" : "8 AV", 1.58, 0.34, [s * 7.25, 3.79, z + 0.12], 0, "#134c36"))
		}
	}
	for (const [x, z] of [[2.71, 5.07], [-0.86, -5.49], [2.4, -22], [-2.17, -30.5]]) {
		street.rod([x, -0.019, z], [x, 0.009, z], 0.439, black)
		street.rod([x, 0.009, z], [x, 0.014, z], 0.396, 0x383636)
		for (let i = -4; i <= 4; i++) street.box([x, 0.016, z + i * 0.072], [0.68 - 0.018 * i * i, 0.009, 0.031], black)
	}
	const root = street.finish("avenue")
	root.add(signs)
	return root
}

// Portable dispatch rack, mast and patch cables on the west canvas wall.
function radioRack(post: Workshop) {
	const channels = new THREE.InstancedMesh(new THREE.BoxGeometry(.025, .031, .074), new THREE.MeshBasicMaterial(), 30)
	channels.name = "patch-bay"
	const slot = new THREE.Matrix4()
	const olive = 0x4d5144
	const x = -7.75, z = -1.83
	post.rod([x, 0.19, z], [x, 6.32, z], 0.058, zinc)
	post.rod([x, 5.71, z], [x, 7.21, z], 0.024, black)
	for (const y of [4.36, 5.42, 6.07]) {
		post.rod([x, y, z - 0.77], [x, y, z + 0.77], 0.017, zinc)
		post.rod([x, y - 0.09, z], [x, y + 0.09, z], 0.098, black)
	}
	post.rod([x, 7.18, z], [x, 7.27, z], 0.047, 0xff3b16, "unlit")
	post.bend([[x, 6.2, z], [x + 0.11, 4.44, z - 0.11], [x, 3.154, z], [-7.49, 2.95, -1.56], [-7.51, 2.648, -0.05]], 0.021, black)

	for (const dz of [-1.68, -1.36, -0.72, 0.27, 0.88, 1.46, 1.84, 2.56])
		post.rod([x, 0.44, dz], [x, 3.068, dz], 0.039, 0x635941, "enamel")
	post.box([-7.55, 1.61, 0.52], [0.34, 2.17, 1.46], olive)
	for (let i = 0; i < 6; i++) {
		const y = 1.024 + 0.27 * i
		post.box([-7.369, y, 0.52], [0.049, 0.25, 1.323], i % 2 ? 0x424445 : 0x73736a)
		post.box([-7.34, y, 0.132], [0.019, 0.125, 0.334], black)
		post.box([-7.32, y, 0.132], [0.019, 0.084, 0.258], 0xbe9952, "unlit")
		for (let j = 0; j < 5; j++) {
			const u = 0.453 + 0.143 * j
			post.rod([-7.35, y, u], [-7.27, y, u], 0.048, black)
			channels.setMatrixAt(i * 5 + j, slot.makeTranslation(-7.341, y + .081, u))
		}
		if (i < 2) continue
		const u = 0.453 + 0.143 * (i - 2)
		post.bend([[-7.27, y, u], [-7.157, y - 0.1, u], [-7.16, y - 0.783, u - 0.23],
			[-7.2, y - 0.73, u + 0.099], [-7.27, y - 0.54, u + 0.143]], 0.012, i % 2 ? 0xb86538 : black)
	}

	// Telephone trunk, CRT power and antenna feed trace back to the rack.
	for (const cx of [-6.67, -3.98]) for (const cz of [-0.83, 2.28]) {
		const end = cz - 0.48
		post.bend([[cx, 1.04, end], [cx, 1.021, end - 0.121], [cx - 0.12, 0.743, end - 0.19],
			[cx - 0.13, 0.21, end - 0.143], [cx - 0.243, 0.031, end - 0.22]], 0.014, black)
		post.bend([[cx - 0.243, 0.031, end - 0.22], [cx - 1.09, 0.026, end - 0.32],
			[-7.525, 0.023, end - 0.22], [-7.46, 0.022, 0.6]], 0.021, black)
	}
	post.rod([-7.46, 0.02, 0.6], [-7.46, 0.561, 0.6], 0.048, black)
	return channels
}

function barrier(post: Workshop, x: number, z: number) {
	post.box([x, 0.13, z], [3.2, 0.253, 0.72], 0x938988, "stone")
	post.box([x, 0.539, z], [3.2, 0.755, 0.38], 0xada496, "stone")
	for (const side of [-1, 1]) {
		post.box([x, 0.312, z + 0.18 * side], [3.2, 0.273, 0.248], 0xa8a194, "stone", [-side * 0.645, 0, 0])
		post.box([x, 0.685, z + 0.2 * side], [3.06, 0.316, 0.037], 0xe3a234)
		for (let i = -4; i <= 4; i++) post.box([x + i * 0.33, 0.685, z + 0.222 * side], [0.16, 0.345, 0.011], 0x1f201f, "enamel", [0, 0, -0.43])
		const light = x + 1.372 * side
		post.box([light, 0.947, z], [0.225, 0.071, 0.186], black)
		post.rod([light, 0.983, z], [light, 1.088, z], 0.065, 0xd1681a)
		post.rod([light, 1.089, z], [light, 1.136, z], 0.067, 0xff9521, "unlit")
		post.rod([light, 1.136, z], [light, 1.167, z], 0.066, black)
		for (let i = 1; i <= 5; i++) post.box([light - i * 0.273 * side, 0.119, z + side * 0.36], [0.096, 0.072, 0.011], 0x48372d)
	}
}

// Open-sided field office and striped Jersey barriers.
export function buildPost(paint: Finishes) {
	const post = new Workshop(paint)
	const channels = radioRack(post)
	post.rod([-5, 4.137, -2.25], [-5, 4.137, 3.229], 0.081, 0x62472f)
	for (const x of [-7.7, -5, -2.25]) {
		for (const z of [-2.02, 3]) {
			post.rod([x, 0, z], [x, 3.37, z], 0.052, zinc)
			post.box([x, 0.12, z], [0.38, 0.24, 0.34], black)
			post.rod([x, 2.46, z], [x + (x < -5 ? 0.76 : -0.76), 3.19, z], 0.029, zinc)
		}
		post.rod([x, 3.22, -2.02], [x, 3.22, 3], 0.064, black)
		post.box([x, 3.152, 0.47], [0.205, 0.085, 1.974], 0x736c61)
		for (const dx of [-0.045, 0.045]) post.rod([x + dx, 3.09, -0.42], [x + dx, 3.09, 1.35], 0.035, 0xfff6d5, "unlit")
		post.bend([[x, 3.11, -0.45], [x + 0.026, 3.011, -1.026], [x, 3.045, -1.92], [x, 3.208, -2.022]], 0.016, black)
		for (const z of [-2.036, 3.027]) {
			for (const y of [0.271, 1.39, 2.722, 3.024]) post.rod([x, y, z], [x, y + 0.064, z], 0.081, black)
			post.box([x, 2.19, z + 0.032], [0.126, 0.226, 0.111], 0x434846)
			post.box([x, 2.19, z + 0.091], [0.063, 0.162, 0.019], 0xf3ab38, "unlit")
		}
	}
	for (const s of [-1, 1]) {
		post.box([-5 + s * 1.47, 3.73, 0.49], [3.09, 0.13, 5.44], 0xb88b35, "enamel", [0, 0, -s*0.275])
		post.box([-5, 3.2, 0.49 + 2.65 * s], [5.96, 0.337, 0.13], 0xc58a27)
		post.box([-5 + s * 2.9, 3.22, 0.49], [0.14, 0.35, 5.23], 0xc58a27)
		for (const dz of [-2.18, -0.86, 0.49, 1.812, 3.152]) {
			post.rod([-5, 4.192, dz], [-5 + s * 2.976, 3.365, dz], 0.039, 0x815432)
			post.rod([-5, 4.073, dz], [-5 + s * 2.976, 3.243, dz], 0.041, black)
		}
		post.rod([-5, 3.242, 0.49 + s * 2.65], [-5, 4.072, 0.49 + s * 2.65], 0.035, black)
		post.bend([[-7.71, 2.928, 0.49 + s * 2.53], [-6.697, 2.704, 0.49 + s * 2.45], [-5.04, 3.182, 0.49 + s * 2.51],
			[-3.387, 2.799, 0.49 + s * 2.38], [-2.268, 3.071, 0.49 + s * 2.51]], 0.018, black)
		for (const x of [s * 3.27, s * 6.6]) barrier(post, x, x < 0 ? 4.16 : -2.1)
		for (let j = 0; j < 7; j++) {
			const x = s * (1.72 + Math.sin(j) * 0.23), z = 5.29 - j * 2.4
			post.box([x, 0.047, z], [0.39, 0.092, 0.39], black)
			post.add(new THREE.CylinderGeometry(0.066, 0.143, 0.694, 14).translate(x, 0.436, z), 0xe5570e, "enamel")
			for (const y of [0.424, 0.612]) post.rod([x, y, z], [x, y + 0.068, z], 0.159 - y * 0.11, 0xf0e8bf)
			post.rod([x, 0.782, z], [x, 0.785, z], 0.05, 0x4b231b)
		}
	}
	post.box([-7.79, 1.79, 0.47], [0.09, 2.71, 4.8], 0x484536)
	// Reinforced transit cases at the rear edge of the post.
	for (const x of [-7.36, -5.99, -2.74]) {
		post.add(new RoundedBoxGeometry(1.23, 0.71, 0.84, 1, 0.061).translate(x, 0.377, -2.81), 0x525345, "enamel")
		post.box([x, 0.567, -2.81], [1.237, 0.037, 0.853], black)
		for (const dx of [-0.414, 0.414]) {
			post.box([x + dx, 0.378, -2.81], [0.077, 0.754, 0.865], black)
			post.box([x + dx, 0.549, -3.254], [0.125, 0.144, 0.033], zinc)
			post.box([x + dx, 0.553, -3.275], [0.069, 0.088, 0.02], black)
		}
		post.box([x, 0.373, -3.233], [0.384, 0.171, 0.023], black)
		post.rod([x - 0.148, 0.403, -3.252], [x + 0.148, 0.403, -3.252], 0.028, zinc)
		post.box([x + 0.231, 0.146, -3.236], [0.223, 0.109, 0.011], 0xb7ae95)
		for (let i = 0; i < 8; i++) post.box([x + 0.162 + i * 0.019, 0.151, -3.244], [0.006 + i % 2 * 0.006, 0.072, 0.008], black)
	}
	// A field survey, orders and marked-up sheets clipped beside the radio.
	post.box([-7.651, 2.066, -0.993], [0.065, 1.301, 1.335], 0x91785b)
	for (const [y, z, turn] of [[2.288, -1.329, -0.073], [2.22, -0.903, 0.125], [1.786, -1.302, 0.064], [1.777, -0.62, -0.16]]) {
		post.box([-7.607, y, z], [0.012, 0.398, 0.283], 0xdbd2b4, "enamel", [turn, 0, 0])
		post.box([-7.595, y + 0.113, z], [0.012, 0.046, 0.192], 0x762821, "enamel", [turn, 0, 0])
		for (let i = 0; i < 5; i++) post.box([-7.593, y + 0.035 - i * 0.038, z], [0.01, 0.012, 0.161], black, "enamel", [turn, 0, 0])
	}
	for (let i = 0; i < 53; i++) {
		const z = Math.sin(i * 17.17) * 5.46, x = Math.cos(i * 4.39) * 3.237 - 4.76
		if (Math.abs(z - 4.16) < 0.56 || (z < -2.15 && z > -3.46)) continue
		post.box([x, 0.011 + 0.002 * (i % 4), z], [0.21, 0.004, 0.298], i % 4 ? 0xb4a999 : 0x987a4e, "enamel", [0, i * 0.753, 0])
	}
	const group = post.finish("checkpoint")
	group.add(placard("FBC    /    WEST INCURSION", 5.86, 0.54, [-5, 3.265, 3.254]))
	group.add(placard("FBC    /    FIELD RELAY    02", 3.481, 0.277, [-5, 3.2, -2.232], Math.PI))
	group.add(channels)
	return { group, channels }
}
