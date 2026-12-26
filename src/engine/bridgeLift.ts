import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

type Plate = [color: number, width: number, height: number, depth: number, x: number, y: number, z: number]
type Indicator = "idle" | "up" | "open" | "down"

const armor = 0x8c8799, sheet = 0xa6a0ad, rail = 0x666575, shadow = 0x373847
const parkedY = -4.5
const dock = 2.4, unseal = 2.65, open = 3.34, close = 7.34, sealed = 8.03, leave = 8.30, away = 10.70

/** Bake fixed sheet-metal pieces into one draw per assembly. */
function plating(parts: Plate[], material: THREE.Material): THREE.Mesh {
	const pieces = parts.map(([tone, w, h, d, x, y, z]) => {
		const piece = new THREE.BoxGeometry(w, h, d).translate(x, y, z)
		const color = new THREE.Color(tone)
		const colors = new Float32Array(piece.attributes.position.count * 3)
		for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
		piece.setAttribute("color", new THREE.BufferAttribute(colors, 3))
		return piece
	})
	const skin = mergeGeometries(pieces)!
	for (const piece of pieces) piece.dispose()
	return new THREE.Mesh(skin, material)
}

/** Deck level is y=0. The bridge is in front of the sill, towards positive Z. */
export class BridgeLift extends THREE.Group {
	readonly callTarget: THREE.Mesh
	readonly casing: THREE.Mesh
	private readonly car = new THREE.Group()
	private readonly landingDoors: THREE.Group[] = []
	private readonly carDoors: THREE.Mesh[] = []
	private readonly button = new THREE.MeshBasicMaterial({ color: 0xb7babc })
	private readonly sign: THREE.CanvasTexture
	private indication: Indicator | null = null
	private elapsed = -1

	constructor(toonMap: THREE.DataTexture) {
		super()
		this.name = "bridge-lift"
		const metal = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonMap })
		// The shaft skins surround an empty well. Below the landing the front is closed.
		const shaft: Plate[] = [
			[rail, 1.72, 7.23, 0.05, 0, -2.285, -0.773],
			[rail, 1.72, 5.87, 0.057, 0, -2.965, -0.025],
			[rail, 1.73, 0.088, 0.13, 0, -0.044, -0.038],
			[armor, 1.72, 0.30, 0.061, 0, 1.18, -0.018],
			[sheet, 1.68, 0.045, 0.044, 0, 1.303, 0.014],
			// The narrower upper casing continues the aft silhouette over the watch.
			[rail, 1.31, 2.37, 0.06, 0, 2.51, -0.754],
			[armor, 1.30, 2.36, 0.05, 0, 2.51, -0.070],
			[sheet, 1.22, 0.98, 0.020, 0, 1.86, -0.040],
			[armor, 1.22, 1.28, 0.020, 0, 3.021, -0.040],
			[sheet, 1.38, 0.082, 0.77, 0, 3.704, -0.40],
		]
		for (const side of [-1, 1]) {
			shaft.push(
				[rail, 0.031, 7.22, 0.745, side * 0.851, -2.29, -0.386],
				[sheet, 0.20, 0.035, 0.74, side * 0.765, 1.311, -0.395],
				[armor, 0.05, 2.36, 0.74, side * 0.644, 2.51, -0.397],
				// Jambs and the outer cheeks cover the two sliding-door pockets.
				[armor, 0.398, 1.042, 0.038, side * 0.649, 0.511, -0.005],
				[sheet, 0.044, 1.046, 0.066, side * 0.436, 0.510, -0.001],
				[rail, 0.018, 7.20, 0.044, side * 0.819, -2.29, -0.58],
			)
		}
		this.casing = plating(shaft, metal)
		this.casing.name = "lift-shaft"
		this.casing.castShadow = this.casing.receiveShadow = true
		this.add(this.casing)

		const cabin: Plate[] = [
			[rail, 1.604, 0.072, 0.61, 0, -0.036, -0.427],
			[sheet, 1.58, 1.06, 0.037, 0, 0.53, -0.712],
			[armor, 1.52, 0.386, 0.017, 0, 0.205, -0.684],
			[sheet, 1.52, 0.595, 0.017, 0, 0.711, -0.684],
			[rail, 1.60, 0.055, 0.605, 0, 1.075, -0.421],
			[shadow, 1.16, 0.025, 0.183, 0, 1.032, -0.405],
		]
		for (const side of [-1, 1]) cabin.push(
			[armor, 0.036, 1.055, 0.585, side * 0.784, 0.529, -0.434],
			[rail, 0.344, 1.047, 0.028, side * 0.603, 0.52, -0.124],
			[rail, 0.025, 0.026, 0.077, side * 0.51, 0.31, -0.64],
		)
		// The mechanism animates the parent so the named assembly tracks its
		// actual world position and keeps any local edits throughout the trip.
		const carBody = new THREE.Group()
		carBody.name = "lift-car"
		carBody.add(plating(cabin, metal))
		const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.22, 10),
			new THREE.MeshStandardMaterial({ color: 0xb6b6bd, metalness: 0.48, roughness: 0.46 }))
		handrail.rotation.z = Math.PI / 2
		handrail.position.set(0, 0.31, -0.602)
		const ceilingLight = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.012, 0.13),
			new THREE.MeshBasicMaterial({ color: 0xffeac9 }))
		ceilingLight.position.set(0, 1.014, -0.405)
		carBody.add(handrail, ceilingLight)
		this.car.add(carBody)
		this.car.position.y = parkedY
		this.add(this.car)

		const pressedSteel = new THREE.MeshToonMaterial({ color: 0xa5a1ac, gradientMap: toonMap })
		const face = new THREE.Shape()
		face.moveTo(-0.184, 0.219)
		for (const [x, y] of [[0.148, 0.219], [0.189, 0.281], [0.189, 0.956],
			[0.151, 1.000], [-0.171, 1.000], [-0.189, 0.978], [-0.189, 0.236]]) face.lineTo(x, y)
		face.closePath()
		const pressedFace = new THREE.ExtrudeGeometry(face, { depth: 0.006, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 })
		for (const side of [-1, 1]) {
			const leaf = plating([
				[rail, 0.413, 1.020, 0.032, 0, 0.515, 0],
				[0x81828e, 0.387, 0.178, 0.014, 0, 0.117, 0.018],
				[rail, 0.012, 0.012, 0.004, -0.163, 0.163, 0.026],
				[rail, 0.012, 0.012, 0.004, 0.163, 0.163, 0.026],
				[shadow, 0.012, 0.988, 0.013, -side * 0.196, 0.512, 0.018],
			], metal)
			const stamping = new THREE.Mesh(pressedFace, pressedSteel)
			stamping.scale.x = side
			stamping.position.z = 0.021
			leaf.add(stamping)
			leaf.name = side < 0 ? "lift-door-left" : "lift-door-right"
			const track = new THREE.Group()
			track.position.set(side * 0.208, 0, -0.066)
			track.add(leaf)
			this.add(track)
			this.landingDoors.push(track)
			const inner = plating([[armor, 0.413, 1.018, 0.024, 0, 0.514, 0]], metal)
			inner.position.set(side * 0.208, 0, -0.161)
			carBody.add(inner)
			this.carDoors.push(inner)
		}

		const console = plating([
			[rail, 0.184, 0.222, 0.030, 0.566, 0.342, 0.027],
			[shadow, 0.146, 0.179, 0.012, 0.566, 0.342, 0.045],
			[shadow, 0.88, 0.176, 0.023, 0, 1.162, 0.007],
		], metal)
		this.add(console)
		const button = new THREE.Group()
		button.name = "lift-button"
		button.position.set(0.566, 0.342, 0.055)
		const call = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.010, 16), this.button)
		call.rotation.x = Math.PI / 2
		const arrowShape = new THREE.Shape()
		arrowShape.moveTo(0, 0.024); arrowShape.lineTo(-0.025, -0.014); arrowShape.lineTo(0.025, -0.014); arrowShape.closePath()
		const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), new THREE.MeshBasicMaterial({ color: 0x353745 }))
		arrow.position.z = 0.006
		button.add(call, arrow)
		this.add(button)

		const canvas = document.createElement("canvas")
		canvas.width = 360
		canvas.height = 64
		this.sign = new THREE.CanvasTexture(canvas)
		this.sign.colorSpace = THREE.SRGBColorSpace
		const head = new THREE.Mesh(new THREE.PlaneGeometry(0.823, 0.147), new THREE.MeshBasicMaterial({ map: this.sign }))
		head.name = "lift-display"
		head.position.set(0, 1.162, 0.021)
		this.add(head)
		this.setIndicator("idle")

		this.callTarget = new THREE.Mesh(new THREE.PlaneGeometry(1.67, 1.29),
			new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))
		this.callTarget.position.set(0, 0.645, 0.065)
		this.add(this.callTarget)
	}

	get state(): Indicator {
		return this.indication ?? "idle"
	}

	get cabin() {
		return { deckOffset: this.car.position.y, doorOpening: THREE.MathUtils.clamp((Math.abs(this.landingDoors[0].position.x) - 0.208) / 0.416, 0, 1) }
	}

	activate(): boolean {
		if (this.elapsed >= 0) return false
		this.elapsed = 0
		this.setIndicator("up")
		return true
	}

	update(dtSeconds: number, reducedMotion: boolean): void {
		if (this.elapsed < 0) return
		if (reducedMotion && this.elapsed < open) this.elapsed = open
		else this.elapsed += Number.isFinite(dtSeconds) ? Math.max(0, dtSeconds) : 0
		if (reducedMotion && this.elapsed >= close) this.elapsed = away
		const t = this.elapsed
		const ease = THREE.MathUtils.smootherstep
		// Doors only move inside the docked interval, with a level stop at each end.
		this.car.position.y = t < dock ? parkedY * (1 - ease(t, 0, dock))
			: parkedY * ease(t, leave, away)
		const travel = 0.416 * (ease(t, unseal, open) - ease(t, close, sealed))
		for (let i = 0; i < 2; i++) {
			const x = (i === 0 ? -1 : 1) * (0.208 + travel)
			this.landingDoors[i].position.x = this.carDoors[i].position.x = x
		}
		if (t >= away) { this.elapsed = -1; this.setIndicator("idle") }
		else this.setIndicator(t < dock ? "up" : t < sealed ? "open" : "down")
	}

	private setIndicator(state: Indicator): void {
		if (state === this.indication) return
		this.indication = state
		const canvas = this.sign.image as HTMLCanvasElement
		const ctx = canvas.getContext("2d")!
		ctx.fillStyle = "#17202a"
		ctx.fillRect(0, 0, canvas.width, canvas.height)
		ctx.fillStyle = "#d9dbce"
		ctx.font = "600 40px monospace"
		ctx.textBaseline = "middle"
		ctx.fillText("BRIDGE", 18, 34)
		ctx.fillStyle = state === "open" ? "#abd9ca" : state === "idle" ? "#788995" : "#edbe7e"
		ctx.font = "bold 44px sans-serif"
		ctx.textAlign = "center"
		ctx.fillText(state === "up" ? "▲" : state === "down" ? "▼" : state === "open" ? "◀ ▶" : "—", 309, 32)
		ctx.textAlign = "start"
		this.sign.needsUpdate = true
		this.button.color.setHex(state === "idle" ? 0xb7babc : state === "open" ? 0x9fd3be : 0xffc27b)
	}

	dispose(): void {
		const materials = new Set<THREE.Material>()
		const geometries = new Set<THREE.BufferGeometry>()
		this.traverse(o => {
			if (o instanceof THREE.Mesh) {
				geometries.add(o.geometry)
				for (const material of Array.isArray(o.material) ? o.material : [o.material]) materials.add(material)
			}
		})
		for (const geometry of geometries) geometry.dispose()
		for (const material of materials) material.dispose()
		this.sign.dispose()
	}
}
