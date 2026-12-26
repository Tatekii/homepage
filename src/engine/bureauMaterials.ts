import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import type { Vec3 } from "./CommandStage"

// Greyscale aggregate and shuttering streaks, tiled in metres on every face.
function grain(wood: boolean) {
	const n = 512, data = new Uint8Array(n * n * 4)
	const noise = THREE.MathUtils.seededRandom
	noise(wood ? 1945 : 1974)
	const ridges = Array.from({ length: n }, () => noise() * 2 - 1)
	for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
		const u = x + 2 * Math.sin(y * Math.PI / 128 + x * 0.03)
		const streak = ridges[Math.floor(u + n) % n]
		const board = ridges[(x >> 5) + (y >> 7) * 16]
		const weathering = 8 * Math.sin(x * .049 + Math.sin(y * .061)) + 6 * Math.cos(y * .11 - Math.sin(x * .22))
		const value = wood ? 185 + 18 * Math.sin(u * 0.18) + 21 * streak + 16 * Math.sin(u * 0.7) + 13 * noise()
			: 178 + 54 * noise() + 12 * streak + 14 * board + weathering - (noise() > 0.975 ? 85 : 0)
		// Form ties and the dark joints of board-formed concrete.
		const joint = x % 256 < 2 || y % 128 < 2
		const pit = Math.hypot(x % 128 - 64, y % 128 - 64)
		const mortar = wood ? 0 : pit < 4 ? 110 : pit < 5 ? -14 : joint ? 65 : y % 128 === 3 ? -30 : 0
		const p = (x + y * n) * 4
		data[p] = data[p + 1] = data[p + 2] = Math.max(0, Math.min(255, value - mortar))
		data[p + 3] = 255
	}
	const map = new THREE.DataTexture(data, n, n)
	map.wrapS = map.wrapT = THREE.RepeatWrapping
	map.magFilter = THREE.LinearFilter
	map.minFilter = THREE.LinearMipmapLinearFilter
	map.generateMipmaps = true
	map.repeat.setScalar(wood ? 1.6 : 0.44)
	map.needsUpdate = true
	return map
}

export function finishes() {
	function surface(wood: boolean) {
		const map = grain(wood)
		const m = new THREE.MeshPhongMaterial({ map, bumpMap: map, bumpScale: wood ? 0.009 : 0.038, vertexColors: true,
			specular: wood ? 0x54453b : 0x25262a, shininess: wood ? 46 : 14 })
		m.addEventListener("dispose", () => map.dispose())
		return m
	}
	return {
		stone: surface(false), wood: surface(true),
		steel: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x393637 }),
		enamel: new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x282b2d }),
		unlit: new THREE.MeshBasicMaterial({ vertexColors: true }),
	}
}

export type Finishes = ReturnType<typeof finishes>

// Keep each editable assembly to one draw per finish, including the pipe bends.
export class Workshop {
	private batches = new Map<THREE.Material, THREE.BufferGeometry[]>()
	constructor(private readonly paint: Finishes) {}

	add(g: THREE.BufferGeometry, hex: number, key: keyof Finishes) {
		const m = this.paint[key]
		if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
		const colors = new Float32Array(g.attributes.position.count * 3)
		const color = new THREE.Color(hex)
		for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
		g.setAttribute("color", new THREE.BufferAttribute(colors, 3))
		if (!this.batches.has(m)) this.batches.set(m, [])
		this.batches.get(m)!.push(g)
	}

	box(p: Vec3, size: Vec3, c: number, key: keyof Finishes = "enamel", rot?: Vec3) {
		const g = new THREE.BoxGeometry(...size)
		if (key === "stone" || key === "wood") {
			const { position, normal, uv } = g.attributes
			for (let i = 0; i < position.count; i++) {
				const x = normal.getX(i) ? position.getZ(i) : position.getX(i)
				const y = normal.getY(i) ? position.getZ(i) : position.getY(i)
				uv.setXY(i, x + p[0] + p[2], y + p[1])
			}
		}
		if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2])
		this.add(g.translate(...p), c, key)
	}

	rod(a: Vec3, b: Vec3, r: number, c: number, key: keyof Finishes = "steel") {
		const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
		const g = new THREE.CylinderGeometry(r, r, axis.length(), 14)
		const middle = new THREE.Vector3(...a).addScaledVector(axis, 0.5)
		g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()))
		this.add(g.translate(middle.x, middle.y, middle.z), c, key)
	}

	bend(path: Vec3[], r: number, c: number) {
		const curve = new THREE.CatmullRomCurve3(path.map(v => new THREE.Vector3(...v)))
		this.add(new THREE.TubeGeometry(curve, 18, r, 10), c, "steel")
	}

	finish(name: string) {
		const root = new THREE.Group()
		root.name = name
		for (const [m, parts] of this.batches) {
			const mesh = new THREE.Mesh(mergeGeometries(parts), m)
			for (const part of parts) part.dispose()
			mesh.castShadow = mesh.receiveShadow = m !== this.paint.unlit
			root.add(mesh)
		}
		this.batches.clear()
		return root
	}
}

export function placard(title: string, w: number, h: number, p: Vec3, yaw = 0, bg = "#15191d") {
	const canvas = document.createElement("canvas")
	canvas.width = 1024
	canvas.height = Math.round(1024 * h / w)
	const ctx = canvas.getContext("2d")!
	ctx.fillStyle = bg
	ctx.fillRect(0, 0, canvas.width, canvas.height)
	ctx.fillStyle = "#f0eee3"
	ctx.font = "bold " + Math.floor(canvas.height * 0.57) + "px Helvetica, Arial, sans-serif"
	ctx.textBaseline = "middle"
	ctx.fillText(title, 36, canvas.height * 0.553, 945)
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	map.anisotropy = 4
	const material = new THREE.MeshBasicMaterial({ map, color: 0xd6d5d0, transparent: bg === "transparent", alphaTest: 0.1 })
	material.addEventListener("dispose", () => map.dispose())
	const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
	sign.position.set(...p)
	sign.rotation.y = yaw
	return sign
}
