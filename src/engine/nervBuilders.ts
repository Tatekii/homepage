import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import type { CommandCrew } from "./commandCrew"
import { BridgeLift } from "./bridgeLift"
import { MAGI_UNITS, type MagiRole, type MagiIndicator } from "./magiIndicators"

export const COL_BG = 0x040710
export const COL_INK = 0x080b12
export const COL_CONCRETE_LIGHT = 0x9ca4b5
export const COL_CONCRETE_MID = 0x5c6579
const SLAB_BEVEL = 0.035

/** Discrete 4-band anime cel shading ramp for crisp architectural contrast. */
export function makeToonGradient(): THREE.DataTexture {
	const data = new Uint8Array([
		58, 66, 92, 255,
		106, 116, 144, 255,
		172, 180, 200, 255,
		242, 246, 254, 255,
	])
	const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat)
	tex.minFilter = THREE.NearestFilter
	tex.magFilter = THREE.NearestFilter
	tex.generateMipmaps = false
	tex.needsUpdate = true
	return tex
}

/** Attaches crisp manga/anime ink crease lines to any hard-surface mesh. */
export function addInk(mesh: THREE.Mesh, color = COL_INK, opacity = 0.92, threshold = 20): THREE.LineSegments {
	const edges = new THREE.EdgesGeometry(mesh.geometry, threshold)
	const line = new THREE.LineSegments(
		edges,
		new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }),
	)
	mesh.add(line)
	return line
}

/** Builds a chamfered concrete/armor block from a 2D footprint using ExtrudeGeometry. */
export function makeChamferedSlab(
	pts: readonly [number, number][],
	height: number,
	color: number,
	toonMap: THREE.DataTexture,
	bevel = SLAB_BEVEL,
): THREE.Mesh {
	const shape = new THREE.Shape()
	pts.forEach(([x, y], i) => {
		if (i === 0) shape.moveTo(x, y)
		else shape.lineTo(x, y)
	})
	shape.closePath()
	const geo = new THREE.ExtrudeGeometry(shape, {
		depth: height,
		bevelEnabled: bevel > 0,
		bevelThickness: bevel,
		bevelSize: bevel,
		bevelSegments: 2,
	})
	geo.rotateX(-Math.PI * 0.5)
	const mesh = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ color, gradientMap: toonMap }))
	addInk(mesh, COL_INK, 0.92, 20)
	return mesh
}

/** High-resolution recessed Central Dogma floor map with panel joints & targeting pit stencil. */
export function makeCommandFloorTexture(): THREE.CanvasTexture {
	const c = document.createElement("canvas")
	c.width = 1024
	c.height = 1024
	const ctx = c.getContext("2d")!

	ctx.fillStyle = "#070b15"
	ctx.fillRect(0, 0, 1024, 1024)

	const step = 64
	for (let gx = 0; gx < 16; gx++) {
		for (let gy = 0; gy < 16; gy++) {
			ctx.fillStyle = (gx + gy) % 2 === 0 ? "rgba(255,255,255,0.012)" : "rgba(0,0,0,0.05)"
			ctx.fillRect(gx * step + 1, gy * step + 1, step - 2, step - 2)
		}
	}
	ctx.strokeStyle = "rgba(116, 185, 255, 0.065)"
	ctx.lineWidth = 1.5
	for (let i = 0; i <= 16; i++) {
		const p = i * step
		ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 1024); ctx.stroke()
		ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(1024, p); ctx.stroke()
	}

	ctx.save()
	ctx.translate(512, 480)
	for (const r of [120, 210, 310, 410]) {
		ctx.strokeStyle = r === 210 ? "rgba(255, 156, 26, 0.20)" : "rgba(116, 185, 255, 0.12)"
		ctx.lineWidth = r === 210 ? 2.2 : 1.4
		ctx.setLineDash(r === 310 ? [12, 10] : [])
		ctx.beginPath()
		ctx.arc(0, 0, r, 0, Math.PI * 2)
		ctx.stroke()
	}
	ctx.setLineDash([])
	ctx.restore()

	const tex = new THREE.CanvasTexture(c)
	tex.colorSpace = THREE.SRGBColorSpace
	tex.anisotropy = 4
	return tex
}

/** Crisp EVA left-wall diagonal amber diamond lattice inside a chamfered octagon aperture (Ref #1). */
export function makeDiamondWallTexture(): THREE.CanvasTexture {
	const c = document.createElement("canvas")
	c.width = 768
	c.height = 384
	const ctx = c.getContext("2d")!
	ctx.clearRect(0, 0, 768, 384)

	ctx.save()
	ctx.beginPath()
	ctx.moveTo(76, 16)
	ctx.lineTo(692, 16)
	ctx.lineTo(752, 128)
	ctx.lineTo(752, 256)
	ctx.lineTo(692, 368)
	ctx.lineTo(76, 368)
	ctx.lineTo(16, 256)
	ctx.lineTo(16, 128)
	ctx.closePath()
	ctx.clip()

	ctx.fillStyle = "rgba(5, 8, 16, 0.86)"
	ctx.fillRect(0, 0, 768, 384)

	ctx.strokeStyle = "#ffb04d"
	ctx.lineWidth = 2.4
	ctx.globalAlpha = 0.82
	const spacing = 42
	for (let k = -420; k < 1200; k += spacing) {
		ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + 384, 384); ctx.stroke()
		ctx.beginPath(); ctx.moveTo(k + 384, 0); ctx.lineTo(k, 384); ctx.stroke()
	}
	ctx.restore()

	const tex = new THREE.CanvasTexture(c)
	tex.colorSpace = THREE.SRGBColorSpace
	return tex
}

/** Paint on the long service doors and the narrower lid, readable from the front of the gallery. */
function makeMagiStencil(number: string, name: string, lid = false): THREE.CanvasTexture {
	const canvas = document.createElement("canvas")
	canvas.width = lid ? 328 : 640
	canvas.height = 320
	const ctx = canvas.getContext("2d")!
	ctx.fillStyle = "#fff"
	ctx.textAlign = "center"
	ctx.textBaseline = "alphabetic"
	ctx.font = '900 246px "Helvetica Neue", Arial, sans-serif'
	ctx.fillText(number, canvas.width / 2, 207)
	ctx.font = lid ? 'bold 48px "Helvetica Neue", Arial, sans-serif' : 'bold 74px "Helvetica Neue", Arial, sans-serif'
	ctx.fillText(name, canvas.width / 2, lid ? 267 : 294, canvas.width - 14)
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	map.anisotropy = 4
	return map
}

export function makeHoloGridTexture(cols = 8, rows = 10): THREE.CanvasTexture {
	const c = document.createElement("canvas")
	c.width = 512
	c.height = 512
	const ctx = c.getContext("2d")!
	ctx.clearRect(0, 0, 512, 512)
	// The scene tints this neutral projection to match the live operation.
	ctx.fillStyle = "rgba(255, 255, 255, 0.035)"
	ctx.fillRect(0, 0, 512, 512)
	ctx.strokeStyle = "rgba(255, 255, 255, 0.92)"
	ctx.lineWidth = 2.6
	for (let i = 0; i <= cols; i++) {
		const x = (i / cols) * 512
		ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke()
	}
	for (let j = 0; j <= rows; j++) {
		const y = (j / rows) * 512
		ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke()
	}
	ctx.fillStyle = "#fff"
	for (let i = 1; i < cols; i += 2) {
		for (let j = 1; j < rows; j += 2) {
			const x = (i / cols) * 512
			const y = (j / rows) * 512
			ctx.fillRect(x - 5, y - 1.5, 10, 3)
			ctx.fillRect(x - 1.5, y - 5, 3, 10)
		}
	}
	const tex = new THREE.CanvasTexture(c)
	tex.colorSpace = THREE.SRGBColorSpace
	return tex
}

export function makeEmergencyHexTexture(): THREE.CanvasTexture {
	const c = document.createElement("canvas")
	c.width = 256
	c.height = 256
	const ctx = c.getContext("2d")!
	ctx.clearRect(0, 0, 256, 256)
	ctx.fillStyle = "#dc2a22"
	ctx.beginPath()
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2 + Math.PI / 6
		const px = 128 + Math.cos(a) * 112
		const py = 128 + Math.sin(a) * 112
		if (k === 0) ctx.moveTo(px, py)
		else ctx.lineTo(px, py)
	}
	ctx.closePath()
	ctx.fill()
	ctx.fillStyle = "#160708"
	ctx.fillRect(16, 108, 224, 40)
	ctx.fillStyle = "#ff453a"
	ctx.font = "bold 24px ui-monospace, monospace"
	ctx.textAlign = "center"
	ctx.fillText("EMERGENCY", 128, 136)
	const tex = new THREE.CanvasTexture(c)
	tex.colorSpace = THREE.SRGBColorSpace
	return tex
}

export function makeHeatTerrainMaterial(): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		vertexShader: `
			varying float vElev;
			varying vec2 vUv;
			void main() {
				vUv = uv;
				vElev = position.z;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}
		`,
		fragmentShader: `
			varying float vElev;
			varying vec2 vUv;
			void main() {
				float cLine = 1.0 - smoothstep(0.0, 0.14, abs(fract(vElev * 16.0) - 0.5));
				float edge = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.94, 1.0, vUv.x))
					* smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.94, 1.0, vUv.y));
				vec3 baseCol = mix(vec3(0.45, 0.08, 0.02), vec3(1.0, 0.48, 0.06), clamp(vElev * 2.4 + 0.45, 0.0, 1.0));
				vec3 col = mix(baseCol, vec3(1.0, 0.82, 0.40), cLine * 0.85);
				float alpha = edge * (0.28 + cLine * 0.60);
				gl_FragColor = vec4(col, alpha);
			}
		`,
	})
}

/** One draw for the recessed bed, raised keycaps, function rail and rotary encoder. */
function makeControlKeys(toonMap: THREE.DataTexture): THREE.Mesh {
	const parts: THREE.BufferGeometry[] = []
	function part(geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
		const rgb = new THREE.Color(color)
		const colors = new Float32Array(geometry.getAttribute("position").count * 3)
		for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
		geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))
		parts.push(geometry.translate(x, y, z))
	}
	const key = (w: number, h: number, d: number, color: number, x: number, y: number, z: number) =>
		part(new THREE.BoxGeometry(w, h, d), color, x, y, z)
	key(0.48, 0.019, 0.155, 0x252936, 0, 0, 0)
	for (const side of [-1, 1]) key(0.013, 0.021, 0.151, 0x787d89, side * 0.232, 0.007, 0)
	for (let row = 0; row < 3; row++) {
		for (let col = 0; col < 9; col++) {
			key(0.026, 0.013, 0.023, row === 0 ? 0xb79073 : 0xb7bbc7,
				-0.200 + col * 0.033 + row * 0.006, 0.014, -0.047 + row * 0.034)
		}
	}
	key(0.162, 0.012, 0.017, 0x909aaa, -0.062, 0.014, 0.051)
	for (let i = 0; i < 3; i++) key(0.024, 0.017, 0.046, i === 2 ? 0xbf7654 : 0x8faeb7, 0.107 + i * 0.035, 0.017, -0.033)
	part(new THREE.CylinderGeometry(0.024, 0.028, 0.023, 12), 0x82929e, 0.162, 0.021, 0.033)
	key(0.007, 0.003, 0.022, 0xe4d4b8, 0.162, 0.034, 0.029)
	const keys = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonMap }))
	for (const geometry of parts) geometry.dispose()
	return keys
}

/** Painted dial graduations and rear ventilation louvers on a replaceable instrument module. */
function makeDialPlate(toonMap: THREE.DataTexture): THREE.Material {
	const canvas = document.createElement("canvas")
	canvas.width = 128
	canvas.height = 256
	const ctx = canvas.getContext("2d")!
	ctx.fillStyle = "#5b6172"
	ctx.fillRect(0, 0, 128, 256)
	ctx.strokeStyle = "#737988"
	ctx.lineWidth = 3
	ctx.strokeRect(3, 3, 122, 250)
	ctx.lineWidth = 4
	for (const cy of [75, 169]) {
		ctx.strokeStyle = "#c3c0af"
		for (let i = 0; i < 9; i++) {
			const a = Math.PI * (0.74 + i * 1.52 / 8)
			ctx.beginPath()
			ctx.moveTo(54 + Math.cos(a) * 29, cy + Math.sin(a) * 29)
			ctx.lineTo(54 + Math.cos(a) * 38, cy + Math.sin(a) * 38)
			ctx.stroke()
		}
	}
	ctx.fillStyle = "#353947"
	for (let i = 0; i < 4; i++) ctx.fillRect(22 + i * 21, 223, 12, 8)
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	return new THREE.MeshToonMaterial({ map, gradientMap: toonMap })
}

/** Beveled sheet metal around an actual through-cut, with glass behind the inner lip. */
function rackScreen(width: number, glassMaterial: THREE.Material, metal: THREE.Material): THREE.Mesh {
	const height = width * 232 / 576
	const rim = width * 0.042, x = width / 2 + rim, y = height / 2 + rim
	const profile = new THREE.Shape()
	profile.moveTo(-x + rim, -y)
	for (const [px, py] of [[-x, -y + rim], [-x, y - rim], [-x + rim, y], [x - rim, y],
		[x, y - rim], [x, -y + rim], [x - rim, -y]]) profile.lineTo(px, py)
	profile.closePath()
	const hole = new THREE.Path()
	hole.moveTo(-width / 2, -height / 2)
	hole.lineTo(width / 2, -height / 2); hole.lineTo(width / 2, height / 2)
	hole.lineTo(-width / 2, height / 2); hole.closePath()
	profile.holes.push(hole)
	const depth = rim * 1.5
	const panel = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, {
		depth, bevelThickness: rim * 0.13, bevelSize: rim * 0.13, bevelSegments: 1,
	}), metal)
	const pane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glassMaterial)
	pane.position.z = depth * 0.87
	panel.add(pane)
	// The back closes the recess for views from the galleries and the bridge.
	const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), metal)
	back.rotation.y = Math.PI
	panel.add(back)
	return panel
}

/** A sealed, serviceable cabinet on its calibrated analysis deck footprint. */
export function buildMagiMonolith(
	role: MagiRole,
	toonMap: THREE.DataTexture,
	indicator: MagiIndicator,
	keys = makeControlKeys(toonMap),
): THREE.Group {
	const group = new THREE.Group()
	const spec = MAGI_UNITS[role]
	group.name = `MAGI ${spec.number} · ${spec.name}`
	// Build at deck scale so that printed type and instrument glass keep their true proportions.
	const footprint: [number, number][] = [
		[-0.36, 0.96], [0.36, 0.96], [0.46, 0.84], [0.46, -0.84],
		[0.36, -0.96], [-0.36, -0.96], [-0.46, -0.84], [-0.46, 0.84],
	]
	const plinth = makeChamferedSlab(footprint, 0.066, 0x454957, toonMap, 0.019)
	const body = makeChamferedSlab(footprint, 0.942, 0xbfc1c6, toonMap, 0.012)
	body.position.y = 0.079
	const gasket = makeChamferedSlab(footprint, 0.024, 0x39343d, toonMap, 0)
	gasket.position.y = 1.021
	const cap = makeChamferedSlab(footprint, 0.08, 0xa42632, toonMap, 0.018)
	cap.position.y = 1.046
	group.add(plinth, body, gasket, cap)

	const ink = new THREE.MeshBasicMaterial({ map: makeMagiStencil(spec.number, spec.name), color: 0x252428, transparent: true, depthWrite: false })
	const steel = new THREE.MeshToonMaterial({ color: 0x60636c, gradientMap: toonMap })
	const finish = new THREE.MeshToonMaterial({ color: 0xd0d0cd, gradientMap: toonMap })
	const bezel = new THREE.MeshToonMaterial({ color: 0x242831, gradientMap: toonMap })
	const screwGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.009, 8)
	screwGeo.rotateX(Math.PI / 2)
	const latchGeo = new THREE.BoxGeometry(0.066, 0.018, 0.014)
	const screenAspect = 576 / 232

	// Each aperture has its own bezel and a full set of UVs. Only its glass emits light.
	function instrumentFace(width: number, height: number, material: THREE.Material) {
		const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 0.026, height + 0.026, 0.015), bezel)
		const glass = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
		glass.position.z = 0.008
		frame.add(glass)
		return frame
	}

	for (const [x, z, yaw, width] of [
		[0, 0.978, 0, 0.685], [0.478, 0, Math.PI / 2, 1.62],
		[-0.478, 0, -Math.PI / 2, 1.62], [0, -0.978, Math.PI, 0.685],
	] as const) {
		const side = x !== 0
		const door = new THREE.Mesh(new THREE.BoxGeometry(width, 0.85, 0.015), finish)
		door.position.set(x, 0.555, z)
		door.rotation.y = yaw
		addInk(door, 0x4b4952, 0.70)
		const printWidth = side ? 0.62 : 0.555
		const print = new THREE.Mesh(new THREE.PlaneGeometry(printWidth, printWidth / 2), ink)
		print.position.set(side ? -0.456 : 0, side ? -0.02 : -0.236, 0.009)
		door.add(print)

		const screenWidth = side ? 0.74 : 0.524
		const screenX = x < 0 ? 0.415 : 0.292
		const screen = instrumentFace(screenWidth, screenWidth / screenAspect, indicator.screenMaterial)
		screen.position.set(side ? screenX : 0, side ? 0.017 : 0.187, 0.012)
		const tubes = instrumentFace(side ? 0.66 : 0.46, side ? 0.135 : 0.094, indicator.material)
		tubes.position.set(screen.position.x, side ? -0.194 : -0.02, 0.012)
		door.add(screen, tubes)
		if (side) {
			// Shallow enough for a standing operator to step straight back into the aisle.
			const pullout = keys.clone()
			pullout.position.set(screenX, -0.296, 0.052)
			pullout.scale.set(1.0, 0.78, 0.54)
			pullout.rotation.x = 0.07
			door.add(pullout)
		}
		for (const dy of [-0.385, 0.385]) {
			for (const dx of [-1, 1]) {
				const screw = new THREE.Mesh(screwGeo, steel)
				screw.position.set(dx * (width / 2 - 0.037), dy, 0.009)
				door.add(screw)
			}
		}
		const latch = new THREE.Mesh(latchGeo, steel)
		latch.position.set(width / 2 - 0.060, -0.323, 0.013)
		door.add(latch)
		group.add(door)
	}

	const white = new THREE.MeshBasicMaterial({ map: makeMagiStencil(spec.number, spec.name, true), color: 0xfff1dc, transparent: true, depthWrite: false })
	const lidMark = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76 * 320 / 328), white)
	lidMark.rotation.x = -Math.PI / 2
	lidMark.position.set(0, 1.146, -0.12)
	group.add(lidMark)

	// The forward lip clears the overhead deck. Its slope faces back toward the bridge.
	const repeaterWidth = 0.615
	const screenHeight = repeaterWidth / screenAspect
	const tubeHeight = 0.084
	const gap = 0.04
	const faceHeight = screenHeight + tubeHeight + gap + 0.026
	const tilt = 0.43
	const run = faceHeight * Math.cos(tilt)
	const rise = faceHeight * Math.sin(tilt)
	const profile = new THREE.Shape()
	profile.moveTo(-run / 2, 0)
	profile.lineTo(run / 2, 0)
	profile.lineTo(run / 2, 0.016 + rise)
	profile.lineTo(-run / 2, 0.016)
	profile.closePath()
	const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: repeaterWidth + 0.026, bevelEnabled: false }), steel)
	wedge.rotation.y = -Math.PI / 2
	wedge.position.set((repeaterWidth + 0.026) / 2, 1.144, 0.633)
	const dial = new THREE.Group()
	dial.rotation.set(tilt - Math.PI / 2, Math.PI, 0, "YXZ")
	dial.position.set(0, 1.16 + rise / 2, 0.633)
	const repeater = instrumentFace(repeaterWidth, screenHeight, indicator.screenMaterial)
	repeater.position.y = (tubeHeight + gap) / 2
	const tubes = instrumentFace(0.48, tubeHeight, indicator.material)
	tubes.position.y = -(screenHeight + gap) / 2
	dial.add(repeater, tubes)
	group.add(wedge, dial)
	return group
}

/** Tileable painted access panels. Extruded cap and side UVs already use deck units. */
function makeArmourTexture(): THREE.CanvasTexture {
	const canvas = document.createElement("canvas")
	canvas.width = canvas.height = 256
	const ctx = canvas.getContext("2d")!
	const paint = ctx.createLinearGradient(0, 0, 120, 256)
	paint.addColorStop(0, "#e1e2e6")
	paint.addColorStop(0.52, "#bfc2cb")
	paint.addColorStop(1, "#bbb9c0")
	ctx.fillStyle = paint
	ctx.fillRect(0, 0, 256, 256)
	ctx.strokeStyle = "#78808b"
	ctx.lineWidth = 2
	ctx.strokeRect(2, 2, 251, 251)
	ctx.strokeStyle = "#ebeaf0"
	ctx.strokeRect(5, 5, 245, 245)
	ctx.fillStyle = "#626772"
	for (const x of [13, 243]) {
		for (const y of [13, 243]) {
			ctx.fillRect(x - 2, y - 2, 4, 4)
		}
	}
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	map.wrapS = map.wrapT = THREE.RepeatWrapping
	map.repeat.set(0.56, 0.56)
	return map
}

/** Paint the bridge cap once in local deck coordinates, including flush access covers. */
function makeBridgeDeckSkin(outline: [number, number][]): THREE.CanvasTexture {
	const xs = outline.map(p => p[0]), zs = outline.map(p => -p[1])
	const left = Math.min(...xs), aft = Math.min(...zs)
	const width = Math.max(...xs) - left, length = Math.max(...zs) - aft
	const canvas = document.createElement("canvas")
	canvas.width = 768
	canvas.height = 1024
	const ctx = canvas.getContext("2d")!
	ctx.scale(canvas.width / width, canvas.height / length)
	ctx.translate(-left, -aft)
	ctx.fillStyle = "#777982"
	ctx.fillRect(left, aft, width, length)
	const deckPaint = ["#d0cbd0", "#cac6cb", "#d4cfd0", "#cbc8cd"]
	for (let col = 0; col < 4; col++) {
		const x = left + col * width / 4
		for (let row = -1; row < 6; row++) {
			const z = aft + row * 1.28 + (col % 2) * 0.38
			ctx.fillStyle = deckPaint[(col * 3 + row + 4) % 4]
			ctx.fillRect(x + 0.009, z + 0.01, width / 4 - 0.018, 1.26)
		}
	}
	for (const z of [-0.02, 2.75]) {
		for (const x of [-1.27, 1.27]) {
			ctx.fillStyle = "#777781"
			ctx.fillRect(x - 0.182, z - 0.239, 0.364, 0.478)
			ctx.fillStyle = "#a9a8ae"
			ctx.fillRect(x - 0.17, z - 0.225, 0.34, 0.45)
			ctx.fillStyle = "#c5c2c6"
			ctx.fillRect(x - 0.14, z - 0.19, 0.28, 0.38)
			ctx.fillStyle = "#797882"
			ctx.fillRect(x - 0.045, z + 0.122, 0.09, 0.018)
		}
	}
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	map.anisotropy = 4
	// ExtrudeGeometry's cap UVs use unscaled shape coordinates (x, -z).
	map.repeat.set(1 / width, 1 / length)
	map.offset.set(-left / width, (aft + length) / length)
	return map
}

function makeChartGlass(): THREE.CanvasTexture {
	const canvas = document.createElement("canvas")
	canvas.width = 384
	canvas.height = 224
	const ctx = canvas.getContext("2d")!
	const light = ctx.createLinearGradient(0, 0, 384, 224)
	light.addColorStop(0, "#428ca5")
	light.addColorStop(0.55, "#88dce2")
	light.addColorStop(1, "#54acbd")
	ctx.fillStyle = light
	ctx.fillRect(0, 0, 384, 224)
	ctx.strokeStyle = "#79bdcc"
	ctx.lineWidth = 1
	for (let x = 0; x <= 384; x += 24) {
		ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 224); ctx.stroke()
	}
	for (let y = 0; y <= 224; y += 24) {
		ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(384, y); ctx.stroke()
	}
	ctx.lineWidth = 2
	for (let ring = 1; ring <= 11; ring++) {
		ctx.beginPath()
		for (let i = 0; i <= 96; i++) {
			const a = i * Math.PI / 48
			const r = ring * (7.4 + 1.45 * Math.sin(3 * a + ring * 0.08) + 0.96 * Math.cos(5 * a))
			const x = 207 + Math.cos(a) * r * 1.65
			const y = 105 + Math.sin(a) * r + 0.20 * (x - 207)
			if (i === 0) ctx.moveTo(x, y)
			else ctx.lineTo(x, y)
		}
		ctx.closePath()
		ctx.strokeStyle = ring % 3 ? "#b5eef1" : "#e7fcff"
		ctx.stroke()
	}
	ctx.fillStyle = "#f2bb78"
	ctx.fillRect(169, 101, 10, 3)
	ctx.fillRect(172, 98, 3, 10)
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	return map
}

function fitBlocks(geometry: THREE.BoxGeometry) {
	return (parent: THREE.Object3D, material: THREE.Material, at: [number, number, number], size: [number, number, number]) => {
		const mesh = new THREE.Mesh(geometry, material)
		mesh.scale.set(...size)
		mesh.position.set(...at)
		parent.add(mesh)
		return mesh
	}
}

/** Open bridge above three independently supported analysis balconies. */
export function buildCommandTower(toonMap: THREE.DataTexture, instruments: Record<MagiRole, MagiIndicator>, crew: CommandCrew, lift = new BridgeLift(toonMap)): THREE.Group {
	const tower = new THREE.Group()
	const keys = makeControlKeys(toonMap)
	const armour = makeArmourTexture()
	const lamp = new THREE.MeshBasicMaterial({ color: 0xffbd7c })
	const cyan = new THREE.MeshBasicMaterial({ color: 0x83cfd6 })
	const fitting = new THREE.BoxGeometry(1, 1, 1)
	const block = fitBlocks(fitting)
	const deckPlan: [number, number][] = [
		[-0.65, -1.45], [0.65, -1.45], [1.12, -0.86], [1.12, 1.18],
		[0.72, 1.46], [-0.72, 1.46], [-1.12, 1.18], [-1.12, -0.86],
	]
	const frame = new THREE.MeshToonMaterial({ color: 0xb9b4c0, gradientMap: toonMap })
	const dark = new THREE.MeshToonMaterial({ color: 0x342f43, gradientMap: toonMap })
	const edge = new THREE.MeshToonMaterial({ color: 0xd3ced0, gradientMap: toonMap })
	const steel = new THREE.MeshToonMaterial({ color: 0x787783, gradientMap: toonMap })
	const port = new THREE.CylinderGeometry(0.048, 0.048, 0.018, 8)
	port.rotateX(Math.PI / 2)


	const foredeckDrop = 0.28
	function balcony(width: number, length: number, height: number, level: "bridge" | "watch" | "analysis" = "analysis", gapEdge?: number) {
		const deck = new THREE.Group()
		const prowExtension = level === "bridge" ? 0.93 : 0
		const outline: [number, number][] = deckPlan.map(([x, y]) => [x * width, y * length + Math.min(y, 0) * prowExtension])
		function hullSection(plan: [number, number][], elevation: number, deckPaint?: THREE.Material) {
			const hull = makeChamferedSlab(plan, height, 0xb4adb7, toonMap)
			const hullPaint = hull.material as THREE.MeshToonMaterial
			hullPaint.map = armour
			if (deckPaint) hull.material = [deckPaint, hullPaint]
			hull.position.y = elevation - height
			deck.add(hull)
		}
		if (level === "bridge") {
			outline[0][1] -= 0.18
			outline[1][1] -= 0.18
			const deckPaint = new THREE.MeshToonMaterial({ map: makeBridgeDeckSkin(outline), gradientMap: toonMap })
			// Cut the hull at its forward shoulders. The middle section's end face is
			// the retaining wall above the foredeck, broken only by the stair flight.
			hullSection(outline.slice(2), 0, deckPaint)
			hullSection([outline[7], outline[0], outline[1], outline[2]], -foredeckDrop, deckPaint)
		} else {
			hullSection(outline, 0)
		}
		function addRim(i: number, ax: number, az: number, bx: number, bz: number) {
			const span = Math.hypot(bx - ax, bz - az)
			const rim = new THREE.Mesh(new THREE.BoxGeometry(span, 0.38, 0.13), frame)
			const elevation = level === "bridge" && (i < 2 || i === 7) ? -foredeckDrop : 0
			rim.position.set((ax + bx) / 2, elevation + 0.15, -(az + bz) / 2)
			rim.rotation.y = Math.atan2(bz - az, bx - ax)
			addInk(rim, COL_INK, 0.6)
			for (const offset of [-0.32, 0.32]) {
				const socket = new THREE.Mesh(port, dark)
				socket.position.set(offset * span, -0.25, 0.055)
				rim.add(socket)
			}
			if (level !== "analysis") {
				// A folded cap and lower return catch grazing light around the bolted face sheets.
				block(rim, edge, [0, 0.176, 0], [span - 0.012, 0.041, 0.161])
				block(rim, steel, [0, -0.134, 0.066], [span - 0.018, 0.029, 0.026])
				if (span > 2.7) {
					for (const t of [-0.25, 0.25]) {
						block(rim, steel, [t * span, 0, -0.068], [0.062, 0.34, 0.048])
						block(rim, dark, [t * span, -0.014, 0.070], [0.012, 0.207, 0.012])
					}
				}
			}
			if (i === 0) {
				// The short prow marker sits inside the lip.
				const rebate = new THREE.Mesh(fitting, dark)
				rebate.scale.set(span * 0.53, 0.081, 0.025)
				rebate.position.set(0, -0.038, 0.078)
				const diffuser = new THREE.Mesh(fitting, lamp)
				diffuser.scale.set(0.87, 0.38, 0.7)
				diffuser.position.z = 0.52
				rebate.add(diffuser)
				rim.add(rebate)
			}
			deck.add(rim)
		}
		for (let i = 0; i < outline.length; i++) {
			if (i === 0 && level === "watch") continue
			const [ax, az] = outline[i]
			const [bx, bz] = outline[(i + 1) % outline.length]
			if (i !== gapEdge) {
				addRim(i, ax, az, bx, bz)
				continue
			}
			const span = Math.hypot(bx - ax, bz - az)
			const t = (span - 0.82) / (2 * span)
			addRim(i, ax, az, ax + (bx - ax) * t, az + (bz - az) * t)
			addRim(i, bx + (ax - bx) * t, bz + (az - bz) * t, bx, bz)
		}
		return deck
	}

	// The hall floor rises in three continuous, clipped terraces around the MAGI.
	// Both the tread and the vertical face are visible around the toe of the tower.
	const riser = 0.29
	for (let level = 0; level < 3; level++) {
		const inset = level * 0.40
		const side = 7.48 - inset
		const corner = 5.05 - inset * 0.45
		const nose = 1.86 - inset * 0.42
		const front = 9.78 - inset * 1.28
		const turn = 5.30 - inset
		const terrace = makeChamferedSlab([[-side, 5.53], [side, 5.53], [side, -turn], [corner, -turn],
			[nose, -front], [-nose, -front], [-corner, -turn], [-side, -turn]],
			riser, 0xa9a5b2, toonMap, 0.014)
		terrace.position.y = level * riser
		tower.add(terrace)
	}
	const spineHeight = 6.25
	const spine = makeChamferedSlab([[-0.64, 5.03], [0.64, 5.03], [0.85, 1.1], [-0.85, 1.1]],
		spineHeight, 0x666375, toonMap)
	tower.add(spine)
	// One armour print per sheet keeps the corner fasteners and paint grain at this scale.
	const singlePlate = armour.clone()
	singlePlate.wrapS = singlePlate.wrapT = THREE.ClampToEdgeWrapping
	singlePlate.repeat.set(1, 1)
	const skin = new THREE.MeshToonMaterial({ color: 0x9b96a5, map: singlePlate, gradientMap: toonMap })
	function facePlate(parent: THREE.Object3D, width: number, low: [number, number], high: [number, number], z: number) {
		const half = width / 2
		const geo = new THREE.BufferGeometry()
		geo.setAttribute("position", new THREE.Float32BufferAttribute(
			[-half, low[0], z, half, low[1], z, half, high[1], z, -half, high[0], z], 3))
		geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
		geo.setIndex([0, 1, 2, 0, 2, 3])
		geo.computeVertexNormals()
		parent.add(new THREE.Mesh(geo, skin))
	}
	// The lower bridge wall sits between the far and near analysis decks.
	// Its recessed nose leaves the upper deck cantilevered over the pit.
	const pierPlan: [number, number][] = [
		[-1.04, -1.82], [1.04, -1.82], [1.10, -1.2], [1.72, 2.75],
		[1.24, 3.15], [-1.24, 3.15], [-1.72, 2.75], [-1.10, -1.2],
	]
	const pier = makeChamferedSlab(pierPlan, 5.84, 0x635f74, toonMap)
	tower.add(pier)
	// A gusset carries the prow over the centerline, ahead of the far balcony.
	const gussetProfile = new THREE.Shape()
	gussetProfile.moveTo(-1.6, 1.2)
	gussetProfile.lineTo(-2.96, 2.85)
	gussetProfile.lineTo(-2.96, 5.73)
	gussetProfile.lineTo(-1.6, 5.73)
	gussetProfile.closePath()
	const gusset = new THREE.Mesh(
		new THREE.ExtrudeGeometry(gussetProfile, { depth: 1.8, bevelEnabled: false }),
		new THREE.MeshToonMaterial({ color: 0x777381, gradientMap: toonMap }),
	)
	gusset.rotation.y = Math.PI / 2
	gusset.position.x = -0.9
	addInk(gusset)
	tower.add(gusset)
	// The raked joint follows the load-bearing gusset.
	facePlate(tower, 1.74, [2.89, 2.89], [4.07, 4.62], 2.964)
	facePlate(tower, 1.74, [4.10, 4.65], [5.70, 5.70], 2.964)
	// Narrow buttresses follow the command hull. The wider gallery landings step
	// down outside them, leaving the analysis balconies clear on both sides.
	const shoulderMap = armour.clone()
	shoulderMap.repeat.set(0.42, 0.30)
	const landingPaint = new THREE.MeshToonMaterial({ color: 0xc8c3ce, map: shoulderMap, gradientMap: toonMap })
	for (const side of [-1, 1]) {
		const flank = new THREE.Group()
		flank.scale.x = side
		tower.add(flank)
		// Each higher landing ends farther aft, exposing a full tread by the next landing.
		for (const [base, height, end, width] of [[3 * riser, 1.08, 3.05, 6.65], [1.95, 1.05, 0.30, 6.50]]) {
			const landing = makeChamferedSlab([[2.66, 4.10], [width - 0.45, 4.10], [width, 3.55],
				[width, -end + 0.40], [width - 0.40, -end], [3.98, -end], [2.66, 0.92]],
				height, 0xa49eac, toonMap, 0.022)
			landing.position.y = base
			landing.material = [landingPaint, landing.material as THREE.Material]
			// Flush maintenance doors face the landing below.
			const door = block(landing, steel, [width - 0.96, 0.30, end + 0.005], [0.38, 0.60, 0.014])
			block(door, frame, [0, -0.01, 0.51], [0.88, 0.92, 0.14])
			block(door, dark, [0.29, -0.04, 0.64], [0.09, 0.12, 0.16])
			flank.add(landing)
		}
		// The buttress returns into the hull aft and narrows alongside the analysis rail.
		const buttress = makeChamferedSlab([[3.04, 1.36], [4.00, 1.36], [4.44, 0.94],
			[4.44, -2.26], [4.28, -2.38], [4.22, -1.00], [3.04, -0.36]],
			2.20, 0x817b90, toonMap, 0.022)
		buttress.position.y = 1.95
		;(buttress.material as THREE.MeshToonMaterial).map = shoulderMap
		flank.add(buttress)
		const shoulder = makeChamferedSlab([[1.04, -1.55], [2.52, -1.55], [3.24, -0.68],
			[3.24, 2.32], [2.65, 3.20], [1.04, 3.20]], 3.72, 0x736e88, toonMap)
		shoulder.position.y = 3 * riser
		;(shoulder.material as THREE.MeshToonMaterial).map = shoulderMap
		flank.add(shoulder)
		const upperShoulder = makeChamferedSlab([[1.04, -0.42], [2.15, -0.42], [2.65, 0.32],
			[2.65, 2.66], [2.20, 3.20], [1.04, 3.20]], 0.83, 0x807b91, toonMap)
		upperShoulder.position.y = 4.59
		flank.add(upperShoulder)
		const hatch = block(shoulder, steel, [2.92, 3.761, 0.06], [0.39, 0.012, 0.43])
		block(hatch, frame, [0, 0.52, 0], [0.92, 0.18, 0.90])
		block(hatch, dark, [0, 0.62, 0.28], [0.24, 0.13, 0.057])
	}
	const bridge = balcony(1.95, 1.8, 0.50, "bridge")
	bridge.position.set(0, 6.17, -1.05)
	// Each stair is one closed stepped section with a solid cheek on either side.
	// Distances are measured away from the upper landing, towards the bow (+Z).
	function stairFlight(z: number, floor: number, rise: number, risers: number, tread: number, width: number) {
		const riser = rise / risers
		const section = new THREE.Shape()
		section.moveTo(0, 0)
		section.lineTo(0, rise - riser)
		for (let i = 1; i < risers; i++) {
			section.lineTo(i * tread, rise - i * riser)
			section.lineTo(i * tread, rise - (i + 1) * riser)
		}
		section.closePath()
		const stair = new THREE.Mesh(new THREE.ExtrudeGeometry(section, { depth: width, bevelEnabled: false }), frame)
		stair.geometry.rotateY(-Math.PI / 2)
		stair.position.set(width / 2, floor, z)
		addInk(stair, 0x676572, 0.68)
		bridge.add(stair)
		for (const i of [1, risers - 1]) {
			block(bridge, edge, [0, floor + rise - i * riser + 0.002, z + i * tread - 0.011], [width - 0.05, 0.004, 0.016])
		}
	}
	const frontFloor = SLAB_BEVEL - foredeckDrop
	const shoulderZ = -deckPlan[2][1] * (1.8 + 0.93)
	stairFlight(shoulderZ + 0.018, frontFloor, foredeckDrop, 5, 0.126, 0.94)
	// One shared chart table with walking space between it and the prow.
	const tabletop: [number, number][] = [
		[-1.03, -0.48], [-0.87, -0.64], [0.87, -0.64], [1.03, -0.48],
		[1.03, 0.48], [0.87, 0.64], [-0.87, 0.64], [-1.03, 0.48],
	]
	const table = new THREE.Group()
	table.position.set(0, 0, 1.28)
	for (const x of [-0.56, 0.56]) {
		block(table, dark, [x, 0.08, 0], [0.32, 0.10, 0.74])
		block(table, steel, [x, 0.175, 0], [0.23, 0.19, 0.65])
	}
	const frameTop = makeChamferedSlab(tabletop, 0.086, 0x9795a0, toonMap, 0.018)
	frameTop.position.y = 0.231
	table.add(frameTop)
	block(table, dark, [0, 0.333, 0], [1.64, 0.013, 0.89])
	const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.59, 0.84),
		new THREE.MeshBasicMaterial({ map: makeChartGlass() }))
	glass.rotation.x = -Math.PI / 2
	glass.position.y = 0.343
	table.add(glass)
	const slip = new THREE.MeshToonMaterial({ color: 0xf2e9cd, gradientMap: toonMap })
	for (const side of [-1, 1]) {
		// Recessed control strips and document clips sit outside the map's glass.
		block(table, dark, [side * 0.908, 0.333, 0], [0.092, 0.025, 0.55])
		for (let k = 0; k < 3; k++) {
			block(table, k === 0 ? cyan : steel, [side * 0.908, 0.35, (k - 1) * 0.13], [0.061, 0.012, 0.075])
		}
		const card = block(table, slip, [side * 0.58, 0.34, -0.465], [0.195, 0.011, 0.12])
		card.rotation.y = side * 0.16
	}
	bridge.add(table)
	crew.post(bridge, -0.94, frontFloor, 3.52, Math.PI + 0.1, "watch", "reason", [[-0.48, 3.33], [-0.15, 3.31]])
	crew.post(bridge, 0.95, frontFloor, 3.27, Math.PI - 0.15, "watch", "tool", [[1.16, 2.83], [1.38, 2.67]])
	crew.post(bridge, -1.17, SLAB_BEVEL, 1.3, -Math.PI / 2, "chart", "reason", [[-1.54, 1.36], [-1.54, 2.15]])
	crew.post(bridge, 0.24, SLAB_BEVEL, 2.04, 0, "chart", "context", [[0.24, 2.16], [-0.55, 2.16]])

	// Raised watch position at the rear of the bridge.
	const watch = balcony(0.69, 0.70, 0.72, "watch", 4)
	watch.position.set(0, 0.72, -1.38)
	// Inboard repeaters flank the open landing and face the officer from either side.
	for (const side of [-1, 1]) {
		const handset = new THREE.Group()
		handset.position.set(side * 0.55, 0.25, 0.48)
		handset.rotation.y = -side * 1.78
		block(handset, frame, [0, -0.10, 0], [0.17, 0.23, 0.21])
		const panel = rackScreen(0.272, (side < 0 ? instruments.model : instruments.context).screenMaterial, dark)
		panel.rotation.x = -0.97
		handset.add(panel)
		const pad = keys.clone()
		pad.scale.setScalar(0.52)
		pad.position.set(0, -0.03, 0.096)
		handset.add(pad)
		watch.add(handset)
	}
	crew.post(watch, 0, SLAB_BEVEL, 0.36, Math.PI, "watch", "reason")
	bridge.add(watch)
	// Continue the watch floor aft to the lift sill, with a clear opening at both ends.
	const watchRear = bridge.position.z + watch.position.z - deckPlan[4][1] * 0.70
	const aftFloor = bridge.position.y + watch.position.y + SLAB_BEVEL
	lift.position.set(0, aftFloor, -5.09)
	tower.add(lift)
	const passageLength = watchRear - lift.position.z
	const passageZ = (watchRear + lift.position.z) / 2
	const treadDepth = 0.13
	const webHeight = aftFloor - treadDepth - spineHeight
	block(tower, steel, [0, spineHeight + webHeight / 2, passageZ], [0.79, webHeight, passageLength])
	block(tower, frame, [0, aftFloor - treadDepth / 2, passageZ], [1.06, treadDepth, passageLength])
	for (const x of [-0.49, 0.49]) {
		block(tower, frame, [x, aftFloor + 0.124, passageZ], [0.075, 0.27, passageLength])
		block(tower, edge, [x, aftFloor + 0.266, passageZ], [0.098, 0.026, passageLength])
	}
	const watchLip = watch.position.z - deckPlan[0][1] * 0.70
	stairFlight(watchLip + 0.018, SLAB_BEVEL, watch.position.y, 10, 0.086, 0.70)
	for (const x of [-1.23, 1.23]) {
		block(bridge, steel, [x, 0.117, -0.51], [0.55, 0.23, 0.28])
		const wing = makeChamferedSlab([[-0.52, -0.21], [0.52, -0.21], [0.52, 0.21], [-0.52, 0.21]],
			0.099, 0xa8a4b2, toonMap, 0.018)
		wing.position.set(x, 0.20, -0.51)
		wing.rotation.y = x * 0.28
		const housing = rackScreen(0.65, (x < 0 ? instruments.model : instruments.tools).screenMaterial, dark)
		housing.rotation.x = -1.16
		housing.position.set(0, 0.155, -0.044)
		wing.add(housing)
		const pad = keys.clone()
		pad.scale.set(1, 0.8, 0.74)
		pad.position.set(0, 0.135, 0.138)
		wing.add(pad)
		bridge.add(wing)
	}
	tower.add(bridge)

	const wingFloor = 3.02
	const forwardFloor = 2.53
	const landing = makeChamferedSlab([[-1.13, -2.04], [1.13, -2.04], [1.13, -2.98],
		[0.47, -2.98], [0.47, -3.19], [-0.47, -3.19], [-0.47, -2.98], [-1.13, -2.98]],
		0.34, 0xa6a0ae, toonMap, 0.012)
	landing.position.y = wingFloor - 0.34
	tower.add(landing)
	// The short central passage descends from the paired stations into the forward bay.
	for (let i = 0; i < 3; i++) {
		const top = wingFloor - (i + 1) * (wingFloor - forwardFloor) / 3
		const depth = i === 2 ? 0.58 : 0.23
		const height = top - (forwardFloor - 0.34)
		block(tower, frame, [0, top - height / 2, 3.19 + i * 0.23 + depth / 2], [0.94, height, depth])
	}
	const stations = [
		{ x: -2.62, z: 2.70, floor: wingFloor, role: "model", gapEdge: 2 },
		{ x: 0, z: 5.87, floor: forwardFloor, role: "context", gapEdge: 4 },
		{ x: 2.62, z: 2.70, floor: wingFloor, role: "tools", gapEdge: 6 },
	] as const
	for (const station of stations) {
		const pedestal = makeChamferedSlab(deckPlan, station.floor - 0.48 - 3 * riser, 0x68617d, toonMap)
		;(pedestal.material as THREE.MeshToonMaterial).map = armour
		pedestal.position.set(station.x, 3 * riser, station.z)
		pedestal.scale.set(1.15, 1, 1.04)
		tower.add(pedestal)
		const deck = balcony(1.36, 1.14, 0.48, "analysis", station.gapEdge)
		deck.position.set(station.x, station.floor, station.z)
		const unit = buildMagiMonolith(station.role, toonMap, instruments[station.role], keys)
		unit.position.z = -0.24
		deck.add(unit)
		const task = station.role === "model" ? "reason" : station.role === "tools" ? "tool" : "context"
		crew.post(deck, -0.77, SLAB_BEVEL, 0.25, -Math.PI / 2, "service", task, [[-0.83, 0.25], [-0.83, -0.54]])
		crew.post(deck, 0.64, SLAB_BEVEL, -0.52, Math.PI / 2, "service", task, [[0.84, -0.52], [0.84, 0.43]])
		tower.add(deck)
	}
	return tower
}

/**
 * Foreground Corner Vice Command Center (Gainax Blueprint pink bays at Bottom-Left / Bottom-Right).
 */
export function buildViceConsoleBay(
	bx: number,
	bz: number,
	instruments: Record<MagiRole, MagiIndicator>,
	toonMap: THREE.DataTexture,
	crew: CommandCrew,
	bridgeTarget: THREE.Vector3,
): THREE.Group {
	const bay = new THREE.Group()
	bay.position.set(bx, 0.02, bz)

	// A deep, chamfered bay terminates each gallery. Its console faces the tower.
	const outline: [number, number][] = [
		[-2.68, 1.65], [-1.94, 2.13], [1.94, 2.13], [2.68, 1.65],
		[2.68, -1.22], [1.72, -2.14], [-1.72, -2.14], [-2.68, -1.22],
	]
	const plinth = makeChamferedSlab(outline, 1.06, COL_CONCRETE_MID, toonMap)
	plinth.position.y = -0.5
	bay.add(plinth)
	const parapet = new THREE.MeshToonMaterial({ color: COL_CONCRETE_LIGHT, gradientMap: toonMap })
	function addRim(x1: number, z1: number, x2: number, z2: number) {
		const rim = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x2 - x1, z2 - z1), 0.31, 0.12), parapet)
		rim.position.set((x1 + x2) / 2, 0.70, -(z1 + z2) / 2)
		rim.rotation.y = Math.atan2(z2 - z1, x2 - x1)
		addInk(rim)
		bay.add(rim)
	}
	const entranceX = Math.sign(bx) * 1.03
	const entranceWidth = 1.32
	for (let i = 0; i < outline.length; i++) {
		const [x1, z1] = outline[i]
		const [x2, z2] = outline[(i + 1) % outline.length]
		if (i === 1) {
			// The gallery supports only the outboard portion of this edge.
			addRim(x1, z1, entranceX - entranceWidth / 2, z2)
			addRim(entranceX + entranceWidth / 2, z1, x2, z2)
		} else addRim(x1, z1, x2, z2)
	}
	const deckY = plinth.position.y + 1.06 + SLAB_BEVEL
	const galleryY = 0.54 - bay.position.y
	const threshold = new THREE.Shape()
	threshold.moveTo(0, 0)
	threshold.lineTo(0.34, 0)
	threshold.lineTo(0.34, deckY - galleryY)
	threshold.closePath()
	const ramp = new THREE.Mesh(new THREE.ExtrudeGeometry(threshold, { depth: entranceWidth, bevelEnabled: false }), parapet)
	ramp.geometry.rotateY(-Math.PI / 2)
	ramp.position.set(entranceX + entranceWidth / 2, galleryY, -outline[1][1] - 0.34)
	bay.add(ramp)

	const chassis = new THREE.MeshToonMaterial({ color: 0x5d6178, gradientMap: toonMap })
	const graphite = new THREE.MeshToonMaterial({ color: 0x303141, gradientMap: toonMap })
	const metal = new THREE.MeshToonMaterial({ color: 0x848999, gradientMap: toonMap })
	const upholstery = new THREE.MeshToonMaterial({ color: 0x444c63, gradientMap: toonMap })
	const block = fitBlocks(new THREE.BoxGeometry(1, 1, 1))
	const keys = makeControlKeys(toonMap)
	const chairFoot = new THREE.CylinderGeometry(0.060, 0.130, 0.035, 12)
	const chairPost = new THREE.CylinderGeometry(0.033, 0.044, 0.15, 10)
	const grip = new THREE.CylinderGeometry(0.022, 0.024, 0.022, 12)
	grip.rotateX(Math.PI / 2)
	const dialPaint = makeDialPlate(toonMap)
	const dialPlate = new THREE.PlaneGeometry(0.155, 0.225)
	const chairShape = new THREE.Shape()
	chairShape.moveTo(-0.084, 0.107)
	for (const [x, y] of [[0.084, 0.107], [0.113, 0.087], [0.130, -0.057],
		[0.107, -0.101], [-0.107, -0.101], [-0.130, -0.057], [-0.113, 0.087]]) chairShape.lineTo(x, y)
	chairShape.closePath()
	const handle = new THREE.Path()
	handle.moveTo(-0.045, 0.054); handle.lineTo(0.045, 0.054)
	handle.lineTo(0.045, 0.075); handle.lineTo(-0.045, 0.075); handle.closePath()
	chairShape.holes.push(handle)
	const seatBack = new THREE.ExtrudeGeometry(chairShape, { depth: 0.028, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 1 })
	const roles: MagiRole[] = bx < 0 ? ["context", "model", "tools"] : ["model", "tools", "context"]

	// The fixed balcony meets the gallery squarely. Only its bank of consoles turns inboard.
	const row = new THREE.Group()
	row.position.z = 0.32
	const dx = bx - bridgeTarget.x, dz = bz + row.position.z - bridgeTarget.z
	row.rotation.y = Math.atan2(dx, dz)
	const bridgeDistance = Math.hypot(dx, dz)
	bay.add(row)
	block(row, graphite, [0, 0.676, -0.55], [3.96, 0.15, 0.18]).castShadow = true
	for (const [i, role] of roles.entries()) {
		const x = (i - 1) * 1.48
		const yaw = Math.atan2(x, bridgeDistance)
		const station = new THREE.Group()
		station.name = `${bx < 0 ? "Port" : "Starboard"} · ${MAGI_UNITS[role].name}`
		station.position.x = x
		station.rotation.y = yaw
		row.add(station)
		const indicator = instruments[role]

		// Two load-bearing cheeks leave space under the front lip for the operator's knees.
		for (const side of [-1, 1]) {
			block(station, chassis, [side * 0.435, 0.696, -0.44], [0.15, 0.204, 0.49]).castShadow = true
			block(station, graphite, [side * 0.435, 0.617, -0.44], [0.18, 0.044, 0.54])
			const hatch = block(station, metal, [side * 0.435, 0.704, -0.193], [0.109, 0.104, 0.009])
			// Recessed pull on the service door under the worktop.
			block(hatch, graphite, [0, 0.30, 0.54], [0.48, 0.063, 0.12])
		}
		const desk = makeChamferedSlab([[-0.595, -0.19], [0.595, -0.19], [0.64, -0.12], [0.64, 0.20],
			[0.55, 0.27], [-0.55, 0.27], [-0.64, 0.2], [-0.64, -0.12]], 0.036, 0x797d91, toonMap, 0.012)
		desk.position.set(0, 0.786, -0.345)
		station.add(desk)

		const dash = new THREE.Group()
		dash.position.set(0, 1.015, -0.54)
		dash.rotation.x = -0.20
		station.add(dash)
		block(dash, chassis, [0, 0, -0.044], [1.15, 0.425, 0.112]).castShadow = true
		const main = rackScreen(0.80, indicator.screenMaterial, graphite)
		main.position.set(0, 0, 0.013)
		dash.add(main)
		block(dash, graphite, [-0.497, 0, 0.030], [0.125, 0.16, 0.034])
		const telltales = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.066), indicator.material)
		telltales.position.set(-0.497, 0, 0.049)
		dash.add(telltales)
		const scale = new THREE.Mesh(dialPlate, dialPaint)
		scale.scale.x = 0.77
		scale.position.set(0.504, 0, 0.024)
		dash.add(scale)
		for (const y of [0.046, -0.036]) {
			const wheel = new THREE.Mesh(grip, metal)
			wheel.position.set(0.495, y, 0.037)
			dash.add(wheel)
			const pointer = block(dash, graphite, [0.495, y + 0.005, 0.049], [0.0045, 0.019, 0.003])
			pointer.rotation.z = y > 0 ? 0.44 : -0.24
		}
		const board = keys.clone()
		board.position.set(0, 0.837, -0.185)
		board.rotation.x = 0.045
		station.add(board)

		// Short uprights fasten both tiers to the console's rear service panel.
		block(dash, graphite, [0, 0, -0.104], [0.97, 0.31, 0.022])
		block(dash, chassis, [0, 0, -0.119], [0.94, 0.284, 0.018])
		for (const x of [-0.34, 0.34]) {
			const upright = block(station, metal, [x, 1.300, -0.709], [0.066, 0.398, 0.054])
			upright.rotation.x = -0.195
			upright.castShadow = true
		}
		const repeaters = new THREE.Group()
		repeaters.position.set(0, 1.482, -0.638)
		repeaters.rotation.x = 0.49
		station.add(repeaters)
		const casing = makeChamferedSlab([[-0.53, -0.13], [0.53, -0.13], [0.566, -0.094], [0.566, 0.094],
			[0.53, 0.13], [-0.53, 0.13], [-0.566, 0.094], [-0.566, -0.094]], 0.082, 0x74798b, toonMap, 0.006)
		casing.rotation.x = Math.PI / 2
		casing.position.z = -0.09
		repeaters.add(casing)
		for (const x of [-0.32, 0.32]) {
			block(repeaters, graphite, [x, 0, -0.096], [0.36, 0.104, 0.016])
			for (const y of [-0.027, 0.004, 0.035]) {
				block(repeaters, chassis, [x, y, -0.108], [0.30, 0.011, 0.018])
			}
		}
		const neighbor = instruments[roles[(i + 1) % roles.length]]
		for (const [index, repeater] of [indicator, neighbor].entries()) {
			const panel = rackScreen(0.496, repeater.screenMaterial, chassis)
			panel.position.set((index - 0.5) * 0.555, 0, -0.003)
			repeaters.add(panel)
		}

		const foot = new THREE.Mesh(chairFoot, graphite)
		foot.position.set(0, 0.613, 0.021)
		const stem = new THREE.Mesh(chairPost, metal)
		stem.position.set(0, 0.688, 0.021)
		station.add(foot, stem)
		const pan = makeChamferedSlab([[-0.13, 0.10], [0.13, 0.10], [0.144, 0.070], [0.144, -0.095],
			[0.103, -0.125], [-0.103, -0.125], [-0.144, -0.095], [-0.144, 0.070]],
			0.023, 0x4f566e, toonMap, 0.009)
		pan.position.set(0, 0.749, 0.009)
		station.add(pan)
		block(station, upholstery, [0, 0.778, -0.006], [0.240, 0.028, 0.177])
		const back = new THREE.Mesh(seatBack, chassis)
		back.position.set(0, 0.878, 0.110)
		back.rotation.x = 0.12
		station.add(back)
		const cushion = block(station, upholstery, [0, 0.875, 0.108], [0.198, 0.111, 0.038])
		cushion.rotation.x = 0.12
		for (const side of [-1, 1]) {
			block(station, metal, [side * 0.137, 0.806, 0.036], [0.020, 0.076, 0.042])
			block(station, graphite, [side * 0.137, 0.850, 0.014], [0.036, 0.020, 0.100])
		}

		const task = role === "model" ? "reason" : role === "tools" ? "tool" : "context"
		crew.post(row, station.position.x, 0.56, station.position.z, station.rotation.y, "console", task)
	}

	return bay
}

/**
 * Calibrated Gainax Recessed Central Pit, Flanking Perimeter Galleries, and Indirect Lighting Teeth.
 */
export function buildCommandBasin(toonMap: THREE.DataTexture): THREE.Group {
	const env = new THREE.Group()

	const floor = new THREE.Mesh(
		new THREE.PlaneGeometry(52, 52),
		new THREE.MeshBasicMaterial({ map: makeCommandFloorTexture() }),
	)
	floor.rotation.x = -Math.PI * 0.5
	floor.position.y = -0.52
	env.add(floor)

	const rear = -14.65
	const front = 12
	const masonry: THREE.BufferGeometry[] = []
	const lamps: THREE.BufferGeometry[] = []
	// All profiles are cut across the right gallery, then run lengthwise along Z.
	function section(points: [number, number][], from: number, to: number, color: number, parts = masonry) {
		const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
		const geo = new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false })
		geo.translate(0, 0, from)
		const colors = new Float32Array(geo.attributes.position.count * 3)
		const paint = new THREE.Color(color)
		for (let i = 0; i < colors.length; i += 3) paint.toArray(colors, i)
		geo.setAttribute("color", new THREE.BufferAttribute(colors, 3))
		parts.push(geo)
	}

	// The support recedes beneath the cantilever, leaving the knee braces visible from the pit.
	section([[7.07, -0.52], [9.32, -0.52], [9.32, 0.48], [6.41, 0.48],
		[6.41, 0.20], [6.52, 0.12], [6.96, 0.12], [7.07, -0.03]], rear, front, 0x565062)
	section([[7.01, -0.52], [7.12, -0.52], [7.12, -0.35], [7.01, -0.39]], rear, front, 0x373749)
	const bays = 22
	const spacing = (front - rear) / bays
	for (let i = 0; i < bays; i++) {
		const z = rear + i * spacing
		const end = z + spacing
		const seam = 0.012
		// A narrow coping stone turns down the fascia. Its joint to the main paving stays flush.
		section([[6.35, 0.25], [6.41, 0.20], [6.50, 0.20], [6.50, 0.47],
			[6.78, 0.47], [6.78, 0.54], [6.40, 0.54], [6.35, 0.49]],
			z + seam, end - seam, 0xa09aab)
		section([[6.80, 0.47], [9.32, 0.47], [9.32, 0.54], [6.80, 0.54]],
			z + seam, end - seam, i % 2 ? 0x837e90 : 0x888395)
		section([[6.43, 0.20], [7.10, 0.20], [7.10, -0.40], [6.93, -0.40],
			[6.46, 0.03]], z + 0.02, z + 0.14, 0x797385)
		// Lenses sit behind the lip, over the haunch. Each light stops short of its bracket.
		section([[6.54, 0.119], [6.61, 0.119], [6.61, 0.091], [6.54, 0.091]],
			z + 0.28, end - 0.15, 0xb5b0a9, lamps)
	}
	const concrete = new THREE.Mesh(mergeGeometries(masonry)!, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonMap }))
	concrete.receiveShadow = true
	const lenses = new THREE.Mesh(mergeGeometries(lamps)!, new THREE.MeshBasicMaterial({ vertexColors: true }))
	for (const mesh of [concrete, lenses]) {
		env.add(mesh)
		const opposite = mesh.clone()
		opposite.scale.x = -1
		env.add(opposite)
	}
	for (const part of [...masonry, ...lamps]) part.dispose()

	return env
}
