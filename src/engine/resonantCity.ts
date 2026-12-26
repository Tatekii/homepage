import * as THREE from "three"

// Each tile spans eight bays and eight floors. Repeating the masonry instead of
// individual windows leaves room for blinds, old glass and weathered mortar.
function facade(style: number, rand: () => number) {
	const bay = 96, side = bay * 8
	const data = new Uint8ClampedArray(side * side * 4)
	function rect(x: number, y: number, w: number, h: number, color: number, value = 1, glass = 0) {
		const r = (color >> 16) * value, g = ((color >> 8) & 255) * value, b = (color & 255) * value
		for (let j = y; j < y + h; j++) for (let i = Math.max(x, 0); i < Math.min(side, x + w); i++) {
			const k = (j * side + i) * 4
			data[k] = r
			data[k + 1] = g
			data[k + 2] = b
			data[k + 3] = 255 - glass
		}
	}
	if (style === 0) {
		rect(0, 0, side, side, 0x79584b)
		for (let j = 0; j < side; j += 3)
			for (let i = -(j % 2) * 5; i < side; i += 10)
				rect(i, j, 9, 2, 0xa56044, 0.53 + rand() * 0.61)
	} else {
		rect(0, 0, side, side, 0x665f58)
		for (let y = 0; y < side; y += 24)
			for (let x = 0; x < side; x += 48)
				rect(x, y, 47, 23, style === 1 ? 0xc8bfaa : 0x6a7372, 0.85 + rand() * 0.15)
	}
	for (let j = 0; j < side; j += bay) for (let i = 0; i < side; i += bay) {
		const x = i + [23, 18, 3][style], y = j + 16, w = [50, 60, 90][style]
		const light = rand() < 0.063
		const trim = style === 0 ? 0x98867b : 0x867767
		// Recessed reveal with a bevelled stone lintel and a shadow below the sill.
		rect(x - 4, y - 8, w + 8, 5, 0x453933)
		rect(x - 4, y + 63, w + 8, 9, trim)
		rect(x - 3, y - 4, w + 6, 69, 0x493c30)
		rect(x, y, w, 63, 0x16191c)
		const brightness = 0.52 + rand() * 0.55
		rect(x + 4, y + 5, w - 6, 55, light ? 0xffbe78 : 0x596369, brightness, 200)
		rect(x + 4, y + 5, w - 6, 18, light ? 0xbb7049 : 0x212a33, brightness, 152)
		rect(x + 4, y + 55, w - 6, 5, light ? 0xe09258 : 0x25272b, brightness, 82)
		if (light) rect(x + 11, y + 47, w - 22, 2, 0xffedb6, 1, 255)
		if (style === 0 && (i + j * 3) % 5 < 2) {
			for (let n = 0; n < 10; n++)
				rect(x + 4 + n, y + 5, 1, 55, 0x967c6a, brightness * (n % 3 ? 1 : 0.74), 60)
		}
		if (rand() < 0.36) {
			const h = Math.floor(5 + rand() * 38)
			rect(x + 4, y + 60 - h, w - 6, h, light ? 0xffecac : 0xa29b93, 0.55 + rand() * 0.43, 84)
			for (let n = 0; n < h; n += 3) rect(x + 4, y + 60 - h + n, w - 6, 1, 0x2a2624)
		}
		rect(x + 1, y + 2, 1, 60, trim)
		rect(x + w / 2 - 1, y, 1, 63, trim)
		rect(x + w / 2, y, 2, 63, 0x191a19)
		if (style === 2) for (const dx of [23, 67]) rect(x + dx, y, 2, 63, 0x191a19)
		rect(x, y + (style ? 45 : 28), w, 3, 0x221f1b)
		rect(x - 3, y - 3, w + 6, 4, 0xb5a692)
		rect(x - 3, y + 63, w + 6, 5, style ? 0xcec2ae : 0x997362)
		if (style !== 2) rect(x + w / 2 - 4, y + 62, 8, 11, 0xd7c4ae)
	}
	const streaks = Array.from({ length: side }, () => rand() * 9)
	for (let i = 0; i < side * side; i++) {
		const grain = rand() * 21 - 7 - streaks[i % side]
		for (let c = 0; c < 3; c++) data[4 * i + c] += grain
	}
	const map = new THREE.DataTexture(new Uint8Array(data.buffer), side, side)
	map.colorSpace = THREE.SRGBColorSpace
	map.wrapS = map.wrapT = THREE.RepeatWrapping
	map.minFilter = THREE.LinearMipmapLinearFilter
	map.magFilter = THREE.LinearFilter
	map.anisotropy = 4
	map.generateMipmaps = true
	map.needsUpdate = true
	return map
}

const iron = 0x342f2c, coping = 0x978675, concrete = 0x766e65
const quarterTurn = Math.PI / 2

const shops = [
	["LAUNDRY", "WASH  &  FOLD", "#255259"], ["HOTEL", "WEST  34TH", "#912c23"],
	["COFFEE", "BAKERY", "#563c31"], ["PARKING", "ENTER  HERE", "#243940"],
	["DELI", "24  HOUR", "#285047"], ["RADIO", "SALES  &  SERVICE", "#7a291e"],
	["PHARMACY", "PRESCRIPTIONS", "#245442"], ["PRINT", "COPY  SHOP", "#66401e"],
]

function shopAtlas() {
	if (typeof document === "undefined") return null
	const canvas = document.createElement("canvas")
	canvas.width = 384
	canvas.height = 192 * shops.length
	const ctx = canvas.getContext("2d")!
	ctx.textAlign = "center"
	for (const [i, [title, line, color]] of shops.entries()) {
		const y = i * 192
		ctx.fillStyle = color
		ctx.fillRect(0, y, 384, 192)
		ctx.strokeStyle = ctx.fillStyle = "#f5dcad"
		ctx.lineWidth = 4
		ctx.strokeRect(10, y + 10, 364, 172)
		ctx.font = "900 87px Helvetica, Arial, sans-serif"
		ctx.fillText(title, 192, y + 106, 326)
		ctx.font = "bold 32px Helvetica, Arial, sans-serif"
		ctx.fillText(line, 192, y + 153, 321)
	}
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	map.anisotropy = 4
	return map
}

export function buildCity() {
	const city = new THREE.Group()
	city.name = "city"
	const rand = THREE.MathUtils.seededRandom
	rand(1931)
	const walls = Array.from({ length: 3 }, () => ({
		xyz: [] as number[], uv: [] as number[], tint: [] as number[], index: [] as number[],
	}))
	const batches = [
		new THREE.BoxGeometry(), new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
		new THREE.ConeGeometry(0.5, 1, 16),
	].map(shape => ({ shape, matrices: [] as THREE.Matrix4[], colors: [] as number[] }))
	let frame = new THREE.Matrix4()
	function at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
		return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "ZXY")).setPosition(x, y, z)
	}
	function part(x: number, y: number, z: number, w: number, h: number, d: number, c: number, angle = 0, shape = 0) {
		const m = new THREE.Matrix4().makeRotationZ(angle).scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z)
		batches[shape].matrices.push(m.premultiply(frame))
		batches[shape].colors.push(c)
	}

	function skin(type: number, w: number, h: number, floors: number) {
		const { xyz, uv, tint, index } = walls[type], i = xyz.length / 3
		const bays = Math.round(w / (type ? 2.6 : 2.44))
		const u = Math.floor(rand() * 8) / 8, v = Math.floor(rand() * 8) / 8
		for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
			const p = new THREE.Vector3((a - 0.5) * w, b * h, 0).applyMatrix4(frame)
			xyz.push(p.x, p.y, p.z)
			uv.push(u + a * bays / 8, v + b * floors / 8)
			const shade = (0.57 + b * 0.55) * (0.96 + 0.15 * Math.sin(p.x * 0.63 + p.z))
			tint.push(shade, shade, shade)
		}
		index.push(i, i + 1, i + 2, i, i + 2, i + 3)
		return bays
	}

	function fireEscape(x: number, floors: number) {
		for (let i = 1; i < floors; i++) {
			const y = i * 3.48
			part(x, y, 0.71, 4.7, 0.11, 1.42, iron)
			part(x, y + 1.06, 1.39, 4.7, 0.08, 0.07, iron)
			for (let j = -10; j <= 10; j++) part(x + j * 0.23, y + 0.54, 1.39, 0.036, 1.08, 0.038, iron)
			for (const side of [-1, 1]) {
				part(x + side * 2.31, y + 1.06, 0.68, 0.05, 0.05, 1.41, iron)
				part(x + side * 2.31, y + 0.51, 0.06, 0.06, 1.1, 0.06, iron)
				if (i < floors - 1) {
					part(x, y + 1.74, 0.69 + side * 0.36, 0.11, 4.72, 0.09, iron, -0.74)
					part(x, y + 2.59, 0.69 + side * 0.36, 0.044, 4.72, 0.05, iron, -0.74)
				}
			}
			if (i < floors - 1) for (let n = 1; n < 14; n++)
				part(x + (n - 7) * 0.225, y + n * 0.249, 0.69, 0.27, 0.06, 0.73, iron)
		}
	}

	// The projecting box signs all share one sheet, including their reverse faces.
	const signFaces: number[] = [], signUV: number[] = []
	function bladeSign(x: number, row: number) {
		part(x, 4.68, 0.96, 0.19, 0.97, 1.8, iron)
		for (const s of [-1, 1]) {
			part(x, 4.68 + s * 0.36, 0.19, 0.081, 0.085, 0.48, iron)
			part(x, 4.68 + s * 0.5, 0.96, 0.22, 0.054, 1.81, coping)
			for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
				const p = new THREE.Vector3(x + s * 0.107, 4.236 + v * 0.89, 0.96 + (0.5 - u) * s * 1.73)
				signFaces.push(...p.applyMatrix4(frame).toArray())
				signUV.push(u, 1 - (row + 1 - v) / shops.length)
			}
		}
	}

	function storefront(w: number, bays: number, awning: number) {
		const b = w / bays
		const entry = Math.floor(rand() * (bays - 1))
		part(0, 1.63, 0.04, w, 3.26, 0.07, 0x242b2d)
		for (let i = 0; i < bays; i++) {
			const x = (i + 0.5) * b - w / 2
			part(x, 1.51, 0.09, b - 0.29, 2.36, 0.04, rand() < 0.64 ? 0x343f45 : 0x252727)
			part(x, 1.42, 0.14, 0.068, 2.7, 0.08, iron)
			part(x, 2.27, 0.13, b, 0.068, 0.08, iron)
			part(x - b / 2 + 0.12, 1.66, 0.16, 0.24, 3.32, 0.34, concrete)
			part(x - b / 2 + 0.12, 0.27, 0.16, 0.37, 0.54, 0.46, iron)
			part(x - b / 2 + 0.12, 2.62, 0.17, 0.37, 0.17, 0.43, coping)
			part(x, 2.45, 0.117, b - 0.29, 0.29, 0.012, (i + entry) % 5 ? 0x52605f : 0xc98d56)
			if (i === entry) {
				part(x, 0.09, 0.33, b - 0.16, 0.18, 0.67, concrete)
				for (const s of [-1, 1]) {
					part(x + s * 0.09, 1.09, 0.24, 0.038, 0.42, 0.086, coping)
					part(x + s * 0.21 * b, 0.36, 0.14, 0.38 * b, 0.32, 0.11, concrete)
					part(x + s * 0.395 * b, 1.38, 0.17, 0.083, 1.92, 0.12, coping)
				}
				part(x - 0.23 * b, 1.61, 0.138, 0.31, 0.41, 0.018, 0xe0d5ba)
				part(x - 0.23 * b, 1.71, 0.151, 0.26, 0.07, 0.011, 0xa3311c)
			} else if (rand() < 0.23) {
				const n = 8 + Math.floor(rand() * 19)
				part(x + 0.12, 2.74 - n * 0.05, 0.2, b - 0.28, n * 0.1, 0.08, 0x5e5a52)
				for (let j = 0; j < n; j++)
					part(x + 0.12, 2.69 - j * 0.1, 0.24, b - 0.28, 0.022, 0.03, iron)
			} else {
				part(x, 0.25, 0.1, b, 0.5, 0.21, concrete)
				part(x, 0.52, 0.18, b, 0.08, 0.18, coping)
				if ((i + entry) % 3 === 0) {
					for (const s of [-1, 1]) {
						part(x + s * 0.24 * b, 1.48, 0.18, b * 0.39, 0.085, 0.068, 0xc38b39, s * 0.73)
						part(x + s * 0.24 * b, 1.48, 0.19, b * 0.39, 0.085, 0.068, 0xb28646, -s * 0.73)
					}
				}
			}
		}
		part(0, 2.94, 0.19, w, 0.55, 0.22, iron)
		part(0, 3.35, 0.16, w + 0.14, 0.21, 0.43, coping)
		if (awning) {
			const x = (entry < bays / 2 ? -1 : 1) * w / 5
			part(x, 2.94, 0.84, w * 0.57, 0.11, 1.29, awning)
			part(x, 2.8, 1.5, w * 0.57, 0.36, 0.08, awning)
			part(x, 2.67, 1.55, w * 0.57, 0.036, 0.02, 0xc2ab82)
			for (let i = -3; i <= 3; i++)
				part(x + i * w * 0.083, 2.8, 1.548, 0.065, 0.36, 0.019, 0xb1a693)
		}
	}

	function rooftop(x: number, h: number) {
		const d = 3.26
		for (const s of [-1, 1]) for (const t of [-1, 1]) {
			part(x + s * 0.97, h + 1.23, -5 + t * 0.97, 0.17, 2.6, 0.17, iron)
			part(x, h + 1.23, -5 + t * 0.97, 0.08, 3.16, 0.08, iron, s * 0.66)
		}
		part(x, h + 4.15, -5, d, 3.52, d, 0x594130, 0, 1)
		for (let i = 0; i <= 5; i++) part(x, h + 2.44 + i * 0.68, -5, d + 0.06, 0.08, d + 0.06, iron, 0, 1)
		part(x, h + 6.33, -5, d + 0.43, 0.94, d + 0.43, iron, 0, 2)
		part(x, h + 2.38, -5, 3.68, 0.2, 3.68, iron)
		for (const side of [-1, 1])
			part(x + side * 0.29, h + 3, -3.24, 0.044, 6, 0.053, coping)
		for (let i = 1; i <= 18; i++)
			part(x, h + 0.32 * i, -3.24, 0.61, 0.039, 0.052, iron)
	}

	function cable(x: number, y: number, z: number, w: number, drop: number) {
		for (let j = 0; j < 12; j++) {
			const a = (j / 6 - 1) * w, b = a + w / 6
			const p = (1 - (a / w) ** 2) * drop, q = (1 - (b / w) ** 2) * drop
			part(x + (a + b) / 2, y + (p + q) / 2, z,
				Math.hypot(b - a, q - p) + 0.05, 0.113, 0.113, iron, Math.atan2(q - p, b - a))
		}
	}

	// Sheared road ends expose slabs, broken piles, conduit and hanging cables.
	function fracture(strip: THREE.Matrix4, end: number) {
		const edge = strip.clone().multiply(at(0, 0, end * 9.1, 0, end === 1 ? Math.PI : 0))
		for (let i = -16; i <= 16; i++) {
			const x = i * 1.83, len = rand() * 3.8
			frame = edge.clone().multiply(at(x, -0.21, 0, rand() * 0.34 - 0.11, rand() * 0.11, rand() * 0.17 - 0.09))
			part(0, -0.1, -len / 2, 1.92, 0.7, len + 0.6, concrete)
			part(0, -1.3, -len * 0.4, 1.84, 1.98, len + 0.4, 0x403835)
			const depth = 1 + rand() * 5.1
			part(0, -1.79 - depth / 2, -0.81, 1.82, depth, 2.2, i % 4 ? 0x615045 : iron)
			for (const dx of [-0.51, 0.5])
				part(dx, -depth - 2.7, -1.17, 0.08, 2.2 + rand() * 3.4, 0.09, 0x40291e, rand() * 0.18 - 0.12)
			if (i % 4 === 0) {
				frame.multiply(at(0, -1.52, -len - 1.52, quarterTurn))
				part(0, 0, 0, 0.89, 4.33, 0.89, 0x76523a, 0, 1)
				part(0, -2.17, 0, 0.99, 0.12, 0.99, iron, 0, 1)
			}
		}
		frame = edge
		for (let i = 0; i < 11; i++)
			cable(i * 4 - 25, 0, -0.46 - i * 0.17, rand() * 7 + 3, rand() * 11 + 1)
	}

	// Local +Z faces the street. Every roof, facade and ladder inherits the
	// block's gravity, even on the underside of the inverted intersection.
	function block(base: THREE.Matrix4, width: number, depth: number, floors: number, type: number, shop = -1) {
		const h = floors * 3.48
		const close = shop >= 0
		const suspended = base.elements[5] < -0.34
		for (let side = 0; side < 4; side++) {
			const w = side % 2 ? depth : width
			frame = base.clone().multiply(at(0, 0, -depth / 2, 0, side * quarterTurn))
				.multiply(at(0, 0, (side % 2 ? width : depth) / 2))
			const bays = skin(type, w, h, floors)
			if ((close || suspended) && side !== 2) {
				// The folded buildings keep their original floor divisions and cornices.
				part(0, h - 0.62, 0.11, w, 0.17, 0.28, iron)
				part(0, h - 0.51, 0.16, w, 0.081, 0.41, coping)
				part(0, h - 3.42, 0.12, w, 0.19, 0.28, coping)
				if (type === 2) {
					for (let i = 1; i < floors; i++)
						part(0, i * 3.48, 0.02, w + 0.12, 0.36, 0.38, 0x566062)
				} else {
					const stone = type === 1 ? 0xb1a696 : 0x8b5445
					for (let j = 0; j <= bays; j += type ? 2 : bays) {
						const x = (j / bays - 0.5) * (w - 0.36)
						part(x, (h + 3) / 2, 0.07, 0.34, h - 3.88, 0.29, stone)
						part(x, 3.6, 0.14, 0.58, 0.29, 0.41, coping)
						part(x, h - 0.81, 0.13, 0.57, 0.37, 0.4, stone)
					}
				}
			}
			if (close && side !== 2) {
				storefront(w, bays, side === 0 && rand() > 0.34 ? (type ? 0x28514e : 0x793729) : 0)
				if (side === 0) bladeSign(w * (shop >= 4 ? -0.425 : 0.34), shop)
				for (let i = 1; i < floors; i++) {
					for (let j = 0; j < bays; j++) {
						const x = ((j + 0.5) / bays - 0.5) * w, y = i * 3.48 + 0.46
						part(x, y, 0.06, 0.65 * w / bays, 0.13, 0.17, coping)
						if (side === 0 && type === 0) {
							part(x, y + 2.54, 0.04, 0.68 * w / bays, 0.17, 0.27, coping)
							part(x, y + 2.53, 0.09, 0.24, 0.29, 0.24, 0xb4a18a)
						}
						if (rand() < 0.16) {
							part(x + 0.2, y + 0.24, 0.26, 0.72, 0.43, 0.53, 0xa4a198)
							part(x + 0.2, y + 0.24, 0.532, 0.57, 0.27, 0.02, 0x343637)
							if (side === 0) for (let n = -1; n <= 1; n++)
								part(x + 0.2, y + 0.24 + n * 0.074, 0.546, 0.56, 0.018, 0.024, 0x908b80)
						}
					}
				}
				for (let i = 0; i < w - 0.4; i += 0.53) part(i - w / 2 + 0.25, h - 0.24, 0.15, 0.23, 0.38, 0.38, concrete)
				if (side === 0 && type === 0) fireEscape(-w * 0.14, floors)
				part(-w / 2 + 0.2, h / 2, 0.09, 0.11, h, 0.16, iron)
			}
		}
		frame = base
		part(0, 0.06, -depth / 2, width, 0.17, depth, iron)
		part(0, h - 0.08, -depth / 2, width + 0.45, 0.28, depth + 0.45, iron)
		part(0, h + 0.14, -depth / 2, width + 0.83, 0.19, depth + 0.83, coping)
		part(0, h + 0.2, -depth / 2, width - 0.76, 0.09, depth - 0.76, 0x423e39)
		part(0, h + 1.41, -depth * 0.62, width * 0.39, 2.48, depth * 0.28, concrete)
		if (close || suspended) {
			part(0, h + 2.65, -depth * 0.62, width * 0.41, 0.16, depth * 0.31, coping)
			for (let j = 0; j < 7; j++)
				part(0, h + 1.08 + j * 0.15, -depth * 0.48, width * 0.33, 0.08, 0.23, iron)
			for (let j = 0; j < 3; j++) {
				const shaft = 2.4 + j * 0.63
				part(width * 0.39, h + shaft / 2, -12 - j, 0.52, shaft, 0.52, 0x834a33)
				part(width * 0.39, h + shaft, -12 - j, 0.75, 0.18, 0.75, coping)
			}
		}
		for (let i = 0; i < 3; i++) part(width * 0.27, h + 0.7, -depth * (0.21 + i * 0.1), 1.16, 1.1, 1.12, iron)
		if (width > 11 && rand() < (close ? 0.49 : 0.2)) rooftop(-width / 4, h)
		if (rand() < 0.4) {
			part(-width / 4, h + 3.33, -13, 0.09, 6.61, 0.09, iron)
			for (let i = 0; i < 4; i++)
				part(-width / 4, h + 6.42 - i * 0.45, -13, 1.06 + i * 0.34, 0.072, 0.066, iron)
		}
		if (suspended) {
			// The suspended street exposes its roofs from below.
			for (let i = -6; i <= 6; i++) {
				const x = i * width / 14
				const len = 1 + rand() * 2.6, z = -rand() * 1.5
				part(x, h + len * 0.42, z, 0.7 + rand(), len, 1.8, i % 3 ? concrete : iron, rand() * 0.55 - 0.21)
				part(x, h + len + 0.6, z, 0.08, rand() * 2.6 + 1.9, 0.08, iron, 0.35 - rand() * 0.7)
			}
			cable(0, h, -0.53, width * 0.43, 5 + rand() * 5)
			cable(-width * 0.16, h, -1.1, width * 0.24, 4 + rand() * 5)
			// Exposed steel beams, radiator fins and a skewed truss on the roof.
			for (let j = -3; j <= 3; j++) {
				part(j * 2, h + 0.49, -depth / 2, 0.21, 0.57, depth - 1, iron)
				part(0, h + 0.51, j * 2 - depth / 2, width - 1, 0.42, 0.18, concrete)
				part(j * 0.61, h + 2.68, -depth * 0.62, 0.32, 0.17, depth * 0.24, iron)
				part(j * 2.26, h + 1.44, -depth + 0.31, 0.21, 3.26, 0.26, iron, j % 2 ? 0.73 : -0.73)
			}
			part(0, h + 2.6, -depth + 0.31, width, 0.3, 0.3, iron)
			cable(0, h + 2.41, -depth + 0.31, width * 0.34, 5.2)
			for (let i = 0; i < 5; i++) {
				const d = 3 + rand() * 5
				part(width * 0.39 - d * 0.035, h + d / 2, -4 - i * 1.3, 0.63, d, 0.63, 0x574536, 0.07, 1)
				part(width * 0.39 - d * 0.07, h + d, -4 - i * 1.3, 0.8, 0.34, 0.8, iron, 0.07, 1)
			}
		}
	}

	for (const s of [-1, 1]) {
		const yaw = -s * quarterTurn
		const blocks = s < 0 ? [[12, 16, 6, 0], [-4, 16, 8, 1], [-37, 18, 5, 0], [-54, 16, 7, 1]]
			: [[10, 20, 7, 1], [-6, 12, 5, 0], [-35, 14, 7, 0], [-52, 20, 6, 2]]
		for (const [i, [z, w, floors, type]] of blocks.entries()) {
			const tilt = z < -40 ? -s * 0.19 : 0
			block(at(s * 12.02, 0, z, 0, yaw, tilt), w - 0.06, 19, floors, type, s < 0 ? i : i + 4)
		}
		for (let i = 0; i < 10; i++) {
			const z = 85 - i * 22
			block(at(s * (33 + rand() * 6), 0, z, 0, yaw), 21, 24, 9 + Math.floor(rand() * 12), i % 3)
			if (z > 20) block(at(s * 12, 0, z + 13, 0, yaw, -s * i * 0.05), 20, 19, 6 + Math.floor(rand() * 5), (i + (s > 0 ? 1 : 0)) % 3)
			block(at(s * (62 + rand() * 12), 0, z, 0, yaw), 21, 22, 17 + Math.floor(rand() * 21), i % 3)
		}
	}

	// This far overhead the silhouette, glazing and wheel contact establish
	// the scale of the upside-down road. Keep all of it in the street batches.
	function parkedCar(strip: THREE.Matrix4, lane: number, z: number, paint: number) {
		frame = strip.clone().multiply(at(lane, 0, z, 0, lane > 0 ? 0.04 : Math.PI - 0.13))
		part(0, 0.63, 0, 1.9, 0.68, 4.7, paint)
		part(0, 1.16, 0.08, 1.65, 0.54, 2.48, 0x273137)
		part(0, 1.46, 0.12, 1.68, 0.1, 2.31, paint)
		for (const side of [-1, 1]) {
			part(side * 0.82, 1.18, 0.14, 0.09, 0.52, 0.16, iron)
			part(side * 0.69, 0.71, 2.37, 0.42, 0.18, 0.06, 0xd32717)
			part(side * 0.69, 0.71, -2.37, 0.42, 0.18, 0.06, 0xffe7ac)
			for (const axle of [-1, 1])
				part(side * 0.88, 0.34, 1.56 * axle, 0.68, 0.23, 0.68, 0x1b191b, quarterTurn, 1)
		}
	}

	// The rising carriageway breaks before the eye of the anomaly. Across the
	// opening, the next three blocks wrap all the way back over the avenue.
	for (const [y, z, pitch, roll, left, right] of [
		[0.53, -70.8, 0.06, 0.005, 7, 6], [4.8, -88.1, 0.42, 0.14, 4, 5],
		[64, -114, 2.04, -0.24, 5, 4], [77.3, -102, 2.57, -0.35, 7, 5],
		[84.3, -85.4, 2.98, -0.4, 10, 7], [85.5, -67.6, 3.18, -0.35, 14, 6],
		[84.4, -49.7, 3.23, -0.22, 12, 10], [82.5, -31.85, 3.27, -0.25, 11, 10],
	]) {
		frame = at(0, y, z, pitch, 0, roll)
		part(0, -1.92, 0, 62, 3.84, 18.5, 0x393839)
		if (pitch > 1) part(0, -2.78, 0, 59, 2.3, 23, 0x3e3832)
		for (const s of [-1, 1]) {
			part(s * 0.16, 0.018, 0, 0.09, 0.032, 17.8, 0xd1a659)
			part(s * 10, 0, 0, 4, 0.34, 18.2, coping)
			for (let i = -2; i <= 2; i++) part(s * 4, 0.02, i * 3.6, 0.14, 0.036, 1.86, 0xe9dcbc)
			part(s * 8.6, 3.37, s * 4, 0.15, 6.68, 0.15, iron)
			part(s * 7.15, 7.28, s * 4, 3.23, 0.15, 0.17, iron, -s * 0.36)
			part(s * 5.55, 7.78, s * 4, 0.83, 0.19, 0.39, iron)
			if (pitch > 1) {
				part(s * 7.96, 0.18, 0, 0.24, 0.22, 18.11, concrete)
				for (let i = -4; i <= 4; i++) part(s * 8.3, 0.17, i * 2, 0.72, 0.08, 0.09, iron)
			}
		}
		if (z === -67.6 || z === -102) {
			for (let i = -7; i <= 7; i++) part(i, 0.036, 5, 0.49, 0.06, 2.81, 0xbfbab2)
			part(-8.6, 3.37, 4, 0.15, 6.68, 0.15, iron)
			cable(0, 6.62, 4, 8.6, -1.8)
			cable(0, 6.54, 4, 8.6, -2.48)
			for (const x of [-3.8, 3.8]) {
				part(x, 4.46, 4, 0.54, 1.54, 0.42, 0xae6b13)
				part(x, 4.46, 3.77, 0.43, 1.39, 0.065, iron)
				part(x, 4.91, 3.71, 0.29, 0.29, 0.083, 0xff3b0b)
			}
		}
		const strip = frame
		if (z === -67.6 || z === -31.85) parkedCar(strip, -6.51, -1, 0xe69323)
		if (z === -49.7 || z === -85.4) parkedCar(strip, 6.43, 4.28, 0xb1a796)
		if (z === -49.7) parkedCar(strip, 6.36, -2.33, 0x6b3430)
		for (const s of [-1, 1]) {
			const base = strip.clone().multiply(at(s * 12, 0, 0, 0, -s * quarterTurn, -s * rand() * 0.22))
			block(base, 17, 19, s < 0 ? left : right, Math.floor(rand() * 3))
		}
		if (z === -31.85) fracture(strip, -1)
		if (z === -114) fracture(strip, 1)
		if (z === -88.1) {
			frame = strip
			for (let i = -12; i <= 12; i++) {
				const d = rand() * 3.2
				part(i * 0.74, d * 0.35, -8.6, 0.9, 0.5 * d, d * 1.9, i % 4 ? 0x524d4b : iron, rand() - 0.5)
			}
		}
	}
	// The two halves of the far approach peel away from one another.
	for (const s of [-1, 1]) {
		frame = at(s * 8, 14.5, -102, 0.95, 0, s * -0.62)
		part(0, -0.85, 0, 13.1, 1.69, 18.72, 0x463c38)
		part(0, 0.1, 0, 0.13, 0.08, 17.85, 0xc99646)
		part(s * 4, 0.16, 0, 3, 0.38, 18.63, coping)
		part(-s * 5, 0.1, 0, 0.22, 0.08, 17.85, 0xc99646)
		part(s * 3, 3.3, 2, 0.23, 6.6, 0.23, iron)
		part(s * 1.8, 6.9, 2, 2.66, 0.24, 0.23, iron, -s * 0.3)
		for (let j = -2; j <= 2; j++) part(-s * 2, 0.08, 3.6 * j, 0.14, 0.04, 2.08, 0xebe2cf)
		for (let i = -4; i <= 4; i++) {
			const t = rand() * 4.1
			part(i * 1.44, 0.18 * t, -8.44 - t, 1.39, 1.11, 1.64 * t, concrete, rand() * 0.34)
		}
		block(at(s * 28, 14, -109, 0.11, -s * quarterTurn, s * 0.81), 19, 16, 5, s < 0 ? 2 : 1)
		block(at(s * 38, 42, -122, 0.28, -s * quarterTurn, s * 1.48), 14, 17, 6, 0)
	}
	for (const s of [-1, 1]) {
		for (let i = 0; i < 12; i++) {
			const r = 28 + rand() * 70
			block(at(s * r, 0, -140 - rand() * 77, 0, -s * 0.24), 18, 19, 13 + Math.floor(22 * rand()), i % 3)
		}
		block(at(s * 14, 0, 113, 0, Math.PI, s * 0.13), 27, 20, s > 0 ? 11 : 16, s > 0 ? 0 : 2)
	}
	for (let i = -3; i <= 3; i++)
		block(at(i * 21, 0, -195 - rand() * 42, 0, rand() * 0.3, rand() * 0.43 - 0.2), 20, 26, Math.floor(5 + rand() * 8), i % 2 ? 1 : 2)
	for (const [style, { xyz, uv, tint, index }] of walls.entries()) {
		const g = new THREE.BufferGeometry()
		g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3))
		g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
		g.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3))
		g.setIndex(index)
		g.computeVertexNormals()
		const map = facade(style, rand)
		const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true })
		// The opaque tile's spare alpha stores glass coverage. A moving reflection
		// of the bright end of the avenue crosses the panes as the viewer turns.
		mat.onBeforeCompile = shader => {
			shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
				vec3 ray = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition), normal), viewMatrix);
				float sky = smoothstep(.06, .65, ray.y);
				float glint = pow(max(0., dot(ray, normalize(vec3(0., .25, -1.)))), 16.);
				vec3 reflected = mix(vec3(.006,.009,.013), vec3(.055,.062,.078), sky);
				reflected += vec3(.32,.15,.047) * glint;
				float inside = smoothstep(.09,.34,diffuseColor.r-diffuseColor.b);
				outgoingLight += (1.-diffuseColor.a) * (reflected + diffuseColor.rgb * inside * .82);
				#include <opaque_fragment>
			`)
		}
		mat.addEventListener("dispose", () => map.dispose())
		const mesh = new THREE.Mesh(g, mat)
		mesh.castShadow = mesh.receiveShadow = true
		city.add(mesh)
	}
	const panels = new THREE.BufferGeometry()
	panels.setAttribute("position", new THREE.Float32BufferAttribute(signFaces, 3))
	panels.setAttribute("uv", new THREE.Float32BufferAttribute(signUV, 2))
	const atlas = shopAtlas()
	const backlight = new THREE.MeshBasicMaterial({ map: atlas, color: 0xbfb4a3 })
	backlight.addEventListener("dispose", () => atlas?.dispose())
	city.add(new THREE.Mesh(panels, backlight))
	const paint = new THREE.MeshLambertMaterial()
	for (const { shape, matrices, colors } of batches) {
		const mesh = new THREE.InstancedMesh(shape, paint, matrices.length)
		const color = new THREE.Color()
		for (const [i, m] of matrices.entries()) {
			mesh.setMatrixAt(i, m)
			mesh.setColorAt(i, color.setHex(colors[i]))
		}
		mesh.receiveShadow = true
		city.add(mesh)
	}
	return city
}
