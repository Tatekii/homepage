import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { createTerminalGlass } from "./terminalGlass"

// Physical end stops and markings for the four analogue gauges.
export const scales = [
	{ name: "MESSAGES", end: 20 }, { name: "LATENCY   ms", end: 100 },
	{ name: "EVENTS", end: 20 }, { name: "MODEL   %", end: 100 },
]

// One printed sheet for the walnut laminate, file covers, tuning scale and key legends.
function printSheet(variant: number) {
	const canvas = document.createElement("canvas")
	canvas.width = canvas.height = 1024
	const ctx = canvas.getContext("2d")!
	let seed = 1729 + variant
	const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
	ctx.fillStyle = "#71513d"
	ctx.fillRect(0, 0, 1024, 448)
	for (let i = 0; i < 4400; i++) {
		ctx.fillStyle = i % 2 ? "#1f140e20" : "#efc29315"
		ctx.fillRect(random() * 1150 - 128, random() * 446, 18 + random() * 175, random() * 2)
	}
	ctx.filter = "blur(10px)"
	ctx.fillStyle = "#170d0abe"
	for (const [x, z, w, d] of [[373, 145, 244, 231], [700, 139, 305, 209], [370, 354, 234, 99], [120, 147, 86, 82]])
		ctx.fillRect(x - w / 2, z - d / 2, w, d)
	ctx.filter = "none"
	ctx.strokeStyle = "#250e0866"
	ctx.lineWidth = 2
	ctx.beginPath()
	ctx.arc(846 + random() * 31, 346, 18, 0, 5.7)
	ctx.stroke()

	// Blacked-out lines and carbon copies on the abandoned work surface.
	for (const x of [0, 256]) {
		ctx.fillStyle = x ? "#ded9bf" : "#ebeadc"
		ctx.fillRect(x, 464, 250, 324)
		ctx.fillStyle = "#2d2c28"
		ctx.font = "bold 14px Helvetica, Arial"
		ctx.fillText(x ? "MESSAGE ROUTING" : "RELAY TRANSCRIPT", x + 18, 498)
		ctx.fillRect(x + 18, 511, 211, 2)
		for (let i = 0; i < 19; i++) {
			if (!(i % 6)) continue
			ctx.fillStyle = i % 7 ? "#646260" : "#100f0d"
			ctx.fillRect(x + 18, 519 + 12 * i, 75 + random() * 130, i % 7 ? 2 : 10)
		}
		ctx.fillStyle = "#96352c"
		ctx.fillText("FILE " + String(variant + 1).padStart(3, "0"), x + 148, 762)
	}
	const scale = scales[variant]
	const backlight = ctx.createLinearGradient(0, 804, 0, 970)
	backlight.addColorStop(0, "#997442")
	backlight.addColorStop(.48, "#ffdf9a")
	backlight.addColorStop(1, "#da9b58")
	ctx.fillStyle = backlight
	ctx.fillRect(0, 804, 1024, 166)
	ctx.fillStyle = "#332317"
	ctx.font = "bold 32px monospace"
	ctx.textAlign = "center"
	for (let i = 0; i <= 100; i++) {
		const x = 42 + i * 9.4
		ctx.fillRect(x, 816, 3, i % 5 ? 18 : i % 10 ? 28 : 42)
		if (!(i % 10)) ctx.fillText(String(scale.end * i / 100), x, 893)
	}
	ctx.fillText(scale.name, 512, 944)
	ctx.fillRect(44, 931, 296, 3)
	ctx.fillRect(684, 931, 296, 3)
	ctx.textAlign = "start"
	ctx.font = "bold 19px monospace"
	const rows = ["1234567890-+!", " QWERTYUIOP[]", " ASDFGHJKL;:/", "  ZXCVBNM,.? "]
	rows.forEach((row, j) => [...row].forEach((letter, i) => {
		const x = 524 + i * 36, y = 475 + j * 36
		ctx.fillStyle = "#cbc6ad"
		ctx.fillRect(x, y, 36, 36)
		ctx.fillStyle = "#272822"
		ctx.fillText(letter, x + 11, y + 24)
	}))
	const sheet = new THREE.CanvasTexture(canvas)
	sheet.colorSpace = THREE.SRGBColorSpace
	sheet.anisotropy = 4
	return sheet
}

export function buildDesk(screen: THREE.Texture, variant: number) {
	const desk = new THREE.Group()
	const black = 0x181915, steel = 0x91928b, ink = 0x383832, cream = 0xd5cdb4, ebony = 0x35261e
	const enamel = variant % 2 ? 0x58625f : 0x65685e
	const bulb = new THREE.MeshBasicMaterial({ color: 0xff993a })
	const painted = new THREE.MeshStandardMaterial({ roughness: 0.58, vertexColors: true })
	const metal = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.53, vertexColors: true })
	const sheet = printSheet(variant)
	const print = new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.71 })
	print.addEventListener("dispose", () => sheet.dispose())
	const batches = new Map<THREE.Material, THREE.BufferGeometry[]>()
	function add(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, material: THREE.Material = painted) {
		const geo = g.index ? g.toNonIndexed() : g
		if (geo !== g) g.dispose()
		geo.translate(x, y, z)
		if (material.vertexColors) {
			const c = new THREE.Color(color)
			const rgb = new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
			for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, c.r, c.g, c.b)
			geo.setAttribute("color", rgb)
		}
		if (!batches.has(material)) batches.set(material, [])
		batches.get(material)!.push(geo)
	}
	function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
		add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d),
			color, x, y, z, color === steel ? metal : painted)
	}
	function dial(color: number, x: number, y: number, z: number, r: number, d: number) {
		add(new THREE.CylinderGeometry(r, r, d, 16).rotateX(Math.PI / 2), color, x, y, z, color === steel ? metal : painted)
	}
	function decal(x: number, y: number, z: number, w: number, h: number, u: number, v: number, dw: number, dh: number, yaw = 0, vertical = false) {
		const face = new THREE.PlaneGeometry(w, h)
		const uv = face.attributes.uv
		for (let i = 0; i < 4; i++) uv.setXY(i, (u + uv.getX(i) * dw) / 1024, 1 - (v + (1 - uv.getY(i)) * dh) / 1024)
		if (!vertical) face.rotateX(-Math.PI / 2).rotateY(yaw)
		add(face, 0xffffff, x, y, z, vertical ? new THREE.MeshBasicMaterial({ map: sheet, color: 0xd1aa83 }) : print)
	}

	// Steel pedestal desk with chrome edge band, recessed pulls and paper tags.
	box(ebony, 0, 0.748, 0, 2.5, 0.062, 1.08, 0.013)
	box(steel, 0, 0.742, 0, 2.501, 0.008, 1.081)
	decal(0, 0.78, 0, 2.474, 1.054, 1, 1, 1022, 442)
	box(enamel, 0, 0.461, -0.435, 2.32, 0.51, 0.048)
	box(enamel, 0, 0.665, 0, 1.23, 0.097, 0.929)
	for (const s of [-1, 1]) {
		const x = s * 0.885
		box(ink, x, 0.059, 0, 0.513, 0.118, 0.82)
		box(enamel, x, 0.409, 0, 0.562, 0.62, 0.94, 0.01)
		for (const y of [0.212, 0.411, 0.61]) {
			box(ink, x, y, 0.473, 0.531, 0.199, 0.01)
			box(enamel, x, y, 0.48, 0.521, 0.19, 0.019, 0.006)
			box(steel, x, y + 0.014, 0.501, 0.154, 0.058, 0.03, 0.005)
			box(black, x, y, 0.517, 0.134, 0.02, 0.003)
			box(cream, x, y + 0.027, 0.517, 0.099, 0.018, 0.003)
		}
	}

	// Deep television chassis with a rubber gasket and a convex phosphor face.
	box(ink, -0.34, 0.806, -0.16, 0.55, 0.052, 0.465, 0.012)
	box(0xa9a592, -0.34, 1.079, -0.236, 0.584, 0.479, 0.547, 0.042)
	box(ink, -0.34, 1.083, -0.029, 0.635, 0.519, 0.058, 0.023)
	box(cream, -0.34, 1.083, 0.037, 0.644, 0.525, 0.092, 0.022)
	box(0x6a6858, -0.34, 1.118, 0.082, 0.544, 0.407, 0.032, 0.015)
	box(black, -0.34, 1.118, 0.098, 0.511, 0.386, 0.021, 0.01)
	const glass = createTerminalGlass(0.48, 0.36, screen)
	glass.geometry.scale(1, 1, 0.012 / 0.23)
	glass.geometry.computeVertexNormals()
	glass.position.set(-0.34, 1.118, 0.11)
	glass.name = ""
	desk.add(glass)
	for (let i = 0; i < 19; i++) {
		box(ink, -0.602 + i * 0.009, 0.874, 0.084, 0.005, 0.032, 0.003)
		box(ink, -0.524 + i * 0.02, 1.319, -0.317, 0.007, 0.003, 0.162)
		box(ink, -0.524 + i * 0.02, 1.161, -0.51, 0.007, 0.126, 0.003)
	}
	for (const x of [-0.107, -0.167]) {
		dial(steel, x, 0.873, 0.086, 0.024, 0.008)
		dial(ink, x, 0.873, 0.098, 0.018, 0.023)
		box(cream, x, 0.883, 0.11, 0.002, 0.012, 0.002)
	}
	box(cream, -0.34, 0.803, 0.328, 0.556, 0.047, 0.221, 0.012)
	box(black, -0.34, 0.827, 0.326, 0.523, 0.005, 0.187)
	for (let i = 0; i < 17; i++) for (let row = 0; row < 5; row++) {
		if (row === 4 && i > 2 && i < 10) continue
		const space = row === 4 && i === 2
		const x = -0.579 + (space ? 5.5 : i) * 0.0298, z = 0.256 + row * 0.035
		const cap = i === 16 && row === 4 ? 0xa04226 : i < 13 && row < 4 ? 0xb8b39f : 0x716f60
		box(cap, x, 0.839, z, space ? 0.234 : 0.026, 0.021, 0.029)
		if (row < 4 && i < 13) decal(x, 0.85, z, 0.026, 0.029, 525 + i * 36, 476 + row * 36, 34, 34)
	}

	// Shortwave receiver, coarse and fine tuning wheels, speaker, patch switches.
	box(ink, 0.45, 0.798, -0.196, 0.668, 0.036, 0.434)
	box(enamel, 0.45, 0.991, -0.196, 0.746, 0.367, 0.475, 0.016)
	box(ink, 0.45, 0.993, 0.04, 0.706, 0.324, 0.028, 0.008)
	box(black, 0.37, 1.085, 0.056, 0.46, 0.086, 0.01)
	decal(0.37, 1.085, 0.062, 0.439, 0.072, 2, 806, 1020, 162, 0, true)
	const needle = new THREE.Mesh(new THREE.BoxGeometry(.005, .071, .003), new THREE.MeshBasicMaterial({ color: 0xb2180c }))
	needle.position.set(.168, 1.085, .064)
	needle.name = "meter-" + (variant + 1)
	desk.add(needle)
	for (const x of [.122, .617]) {
		for (const y of [.854, 1.136]) dial(steel, x, y, .058, .006, .007)
	}
	for (let i = 0; i < 11; i++) box(black, 0.693, 0.937 + i * 0.014, 0.057, 0.14, 0.008, 0.007)
	for (const x of [0.2, 0.537]) {
		dial(steel, x, 0.937, 0.063, 0.071, 0.02)
		dial(black, x, 0.937, 0.084, 0.061, 0.052)
		dial(steel, x, 0.937, 0.11, 0.042, 0.005)
		box(cream, x, 0.988, 0.111, 0.005, 0.015, 0.003)
	}
	for (let i = 0; i < 5; i++) {
		const x = 0.29 + 0.039 * i
		dial(steel, x, 0.985, 0.066, 0.015, 0.025)
		box(i === 4 ? 0xbf4732 : cream, x, 0.915, 0.073, 0.031, 0.046, 0.038, 0.004)
	}
	dial(steel, 0.745, 1.124, 0.061, 0.023, 0.016)
	add(new THREE.SphereGeometry(0.016, 12, 8), 0, 0.745, 1.124, 0.073, bulb)

	// Bent brass lamp arm and long enamel shade.
	add(new THREE.CylinderGeometry(0.086, 0.11, 0.04, 20), ink, -0.948, 0.8, -0.189)
	const arm = new THREE.CatmullRomCurve3([[-0.948, 0.816, -0.189], [-0.948, 1.17, -0.189],
		[-0.948, 1.249, -0.142], [-0.948, 1.249, 0.09]].map(p => new THREE.Vector3(...p)))
	add(new THREE.TubeGeometry(arm, 20, 0.012, 8), 0xc4a16f, 0, 0, 0, metal)
	box(0x344540, -0.948, 1.25, 0.08, 0.436, 0.091, 0.154, 0.041)
	add(new THREE.BoxGeometry(0.388, 0.012, 0.113), 0, -0.948, 1.203, 0.08, new THREE.MeshBasicMaterial({ color: 0xffe3ad }))
	for (const side of [-1, 1]) {
		const x = side < 0 ? -0.93 : 0.396, z = side < 0 ? 0.214 : 0.308
		const yaw = Math.sin(variant + side) * 0.19, stack = side < 0 ? 0.027 : 0.009
		add(new THREE.BoxGeometry(0.31, stack, 0.36).rotateY(yaw), 0xbb9258, x, 0.78 + stack / 2, z)
		decal(x, 0.781 + stack, z, 0.247, 0.32, side < 0 ? 1 : 257, 465, 248, 322, yaw + 0.035)
	}
	for (let i = 0; i < 4 + variant % 3; i++) {
		const y = 0.805 + i * 0.054
		box(0xb6a78b, 1.024, y, -0.219, 0.269, 0.047, 0.388)
		box(i % 2 ? 0xa28258 : 0x7a5135, 1.024, y + 0.025, -0.219, 0.287, 0.006, 0.4)
	}
	// Jacketed leads drape around the receiver, behind the tuning knobs.
	for (const [x, end] of [[-.18, -.74], [.31, .82]]) {
		const cord = new THREE.CatmullRomCurve3([[x,.858,-.425],[x,.827,-.57],[end,.58,-.64],[end,.14,-.54],
			[end+.15,.018,-.33],[end+.33,.02,-.62],[.22,.018,-.72],[.24,.34,-.47]].map(p => new THREE.Vector3(...p)))
		add(new THREE.TubeGeometry(cord, 42, .012, 6), black, 0, 0, 0)
	}
	const pencil = new THREE.CylinderGeometry(.006, .006, .194, 8).rotateZ(1.35)
	add(pencil.rotateX(-Math.PI / 2), 0xe0942b, .104, .787, .405)
	const mug = variant % 2 ? 0.964 : 0.832
	add(new THREE.CylinderGeometry(0.055, 0.049, 0.129, 24), cream, mug, 0.845, 0.242)
	add(new THREE.TorusGeometry(0.041, 0.009, 8, 16), cream, mug + 0.056, 0.85, 0.242)
	add(new THREE.CylinderGeometry(0.049, 0.049, 0.002, 24), ebony, mug, 0.91, 0.242)
	for (const [material, parts] of batches) {
		const mesh = new THREE.Mesh(mergeGeometries(parts), material)
		mesh.castShadow = mesh.receiveShadow = material instanceof THREE.MeshStandardMaterial
		desk.add(mesh)
		for (const part of parts) part.dispose()
	}
	return { desk, bulb, needle }
}
