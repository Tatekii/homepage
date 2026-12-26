import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

// The glass light box is set behind the mullions; the blue canopy and the sill project into the hall.
const rear = -14.65
const front = 12
const length = front - rear
const bays = 22
const pitch = length / bays
export const GLAZING_REFLECTION_LAYER = 1

/** The upper wall turns gently towards the ceiling and disappears into the dark overhead space. */
export function upperWallReturn(width: number, bottom: number): THREE.Mesh {
	const rows = [[bottom - 0.015, 0, 0x131829], [10.08, 0, 0x111727],
		[10.40, 0.14, 0x101422], [11.90, 0.72, 0x040710]]
	const positions: number[] = [], colors: number[] = [], indices: number[] = []
	for (const [i, [height, inset, tint]] of rows.entries()) {
		const half = width / 2 - inset
		positions.push(-half, height, inset, half, height, inset)
		const { r, g, b } = new THREE.Color(tint)
		colors.push(r, g, b, r, g, b)
		if (i > 0) {
			const left = i * 2
			indices.push(left - 2, left - 1, left, left - 1, left + 1, left)
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
	geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
	geometry.setIndex(indices)
	const cove = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))
	cove.layers.enable(GLAZING_REFLECTION_LAYER)
	return cove
}

// The underside meets the sloped wall returns. From the overhead view it is culled.
export function buildCeiling() {
	const canvas = document.createElement("canvas")
	canvas.width = 1024
	canvas.height = 1536
	const ctx = canvas.getContext("2d")!
	ctx.fillStyle = "#040710"
	ctx.fillRect(0, 0, 1024, 1536)
	for (let x = 0; x < 1024; x += 128) {
		for (let y = 0; y < 1536; y += 128) {
			ctx.fillStyle = "#090f20"
			ctx.fillRect(x + 2, y + 2, 124, 124)
			ctx.fillStyle = "#141c30"
			ctx.fillRect(x + 2, y + 2, 124, 2)
			if (x === 128 || x === 768) {
				ctx.fillStyle = "#020611"
				for (let i = 0; i < 11; i++) ctx.fillRect(x + 28, y + 20 + i * 8, 72, 4)
			}
			if (x === 256 || x === 640) {
				ctx.shadowBlur = 18
				ctx.shadowColor = "#405e9a"
				ctx.fillStyle = "#48608a"
				ctx.fillRect(x + 62, y + 15, 4, 98)
				ctx.shadowBlur = 0
			}
		}
	}
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	const material = new THREE.MeshBasicMaterial({ map, fog: false })
	material.addEventListener("dispose", () => map.dispose())
	const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(17.16, length - 1.44), material)
	ceiling.rotation.x = Math.PI / 2
	ceiling.position.set(0, 11.9, (front + rear) / 2)
	return ceiling
}

function paintedStrip(stops: [number, string][], glass: boolean): THREE.CanvasTexture {
	const canvas = document.createElement("canvas")
	canvas.width = 1536
	canvas.height = 256
	const ctx = canvas.getContext("2d")!
	const wash = ctx.createLinearGradient(0, 0, 0, canvas.height)
	for (const [offset, color] of stops) wash.addColorStop(offset, color)
	ctx.fillStyle = wash
	ctx.fillRect(0, 0, canvas.width, canvas.height)
	if (glass) {
		// Broad reflected shapes travel across several lights of glass without restarting at a jamb.
		for (const start of [-205, 310, 718, 1234]) {
			const light = ctx.createLinearGradient(start, 5, start + 172, 208)
			light.addColorStop(0, "rgba(244,250,255,0.16)")
			light.addColorStop(1, "rgba(211,230,247,0)")
			ctx.fillStyle = light
			ctx.beginPath()
			ctx.moveTo(start, 0)
			ctx.lineTo(start + 142, 0)
			ctx.lineTo(start + 472, 226)
			ctx.lineTo(start + 401, 236)
			ctx.fill()
		}
	}
	// Dither the long phosphor gradients at texture resolution so the wide band does not posterize.
	const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
	let noise = 731
	for (let i = 0; i < pixels.data.length; i += 4) {
		noise = (Math.imul(noise, 1664525) + 1013904223) | 0
		const tone = ((noise >>> 29) - 3.5) * 0.75
		pixels.data[i] += tone
		pixels.data[i + 1] += tone
		pixels.data[i + 2] += tone
	}
	ctx.putImageData(pixels, 0, 0)
	const texture = new THREE.CanvasTexture(canvas)
	texture.colorSpace = THREE.SRGBColorSpace
	return texture
}

// One thin reflective skin over the recessed diffuser. Only the grazing reflection changes with the camera.
function glassReflection(probe: THREE.CubeCamera): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		uniforms: { room: { value: probe.renderTarget.texture }, origin: { value: probe.position } },
		transparent: true,
		depthWrite: false,
		vertexShader: `varying vec3 point; varying vec3 facing;
			void main() {
				vec4 world = modelMatrix * vec4(position, 1.0);
				point = world.xyz;
				facing = mat3(modelMatrix) * normal;
				gl_Position = projectionMatrix * viewMatrix * world;
			}`,
		fragmentShader: `uniform samplerCube room; uniform vec3 origin;
			varying vec3 point; varying vec3 facing;
			void main() {
				vec3 eye = normalize(cameraPosition - point), n = normalize(facing);
				vec3 ray = reflect(-eye, n);
				vec3 limit = mix(vec3(-9.4, -0.53, -14.65), vec3(9.4, 9.8, 12.0), step(vec3(0.0), ray));
				vec3 distances = abs(limit - point) / max(abs(ray), vec3(0.0001));
				vec3 hit = point + ray * min(min(distances.x, distances.y), distances.z);
				vec3 reflection = textureLod(room, hit - origin, 1.8).rgb;
				float grazing = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 2.0);
				gl_FragColor = vec4(mix(reflection, vec3(0.24, 0.36, 0.48), 0.12), 0.15 + 0.32 * grazing);
				#include <colorspace_fragment>
			}`,
	})
}

// One soft pool per bay. The shadow at each mullion widens and softens towards the pit.
function windowSpill(): THREE.MeshBasicMaterial {
	const canvas = document.createElement("canvas")
	canvas.width = canvas.height = 128
	const ctx = canvas.getContext("2d")!
	const pixels = ctx.createImageData(128, 128)
	for (let y = 0; y < 128; y++) {
		const outward = y / 127
		for (let x = 0; x < 128; x++) {
			const seam = Math.abs(((x / 128 - outward * 0.26 + 1.5) % 1) - 0.5)
			const shadow = Math.exp(-Math.pow(seam / (0.05 + 0.27 * outward), 2))
			const alpha = Math.pow(1 - outward, 1.8) * (1 - shadow * 0.79)
			const i = (y * 128 + x) * 4
			pixels.data.set([153, 204, 233, Math.round(104 * alpha)], i)
		}
	}
	ctx.putImageData(pixels, 0, 0)
	const texture = new THREE.CanvasTexture(canvas)
	texture.colorSpace = THREE.SRGBColorSpace
	texture.wrapS = THREE.RepeatWrapping
	texture.repeat.x = bays
	return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
}

export function buildGalleryWalls(probe: THREE.CubeCamera, readout: THREE.Texture): [THREE.Group, THREE.Group] {
	const wall = new THREE.Group()
	const batches = new Map<THREE.Material, THREE.BufferGeometry[]>()
	function add(geometry: THREE.BufferGeometry, material: THREE.Material) {
		const parts = batches.get(material) ?? []
		parts.push(geometry.index ? geometry.toNonIndexed() : geometry)
		batches.set(material, parts)
	}
	function box(material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
		add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), material)
	}
	function rail(material: THREE.Material, start: number, end: number, section: [number, number][]) {
		const shape = new THREE.Shape(section.map(([depth, height]) => new THREE.Vector2(-depth, height)))
		const geom = new THREE.ExtrudeGeometry(shape, { depth: end - start, bevelEnabled: false })
		geom.rotateY(Math.PI / 2).translate(start, 0, 0)
		add(geom, material)
	}

	const gasket = new THREE.MeshStandardMaterial({ color: 0x20283a, emissive: 0x0c1520, roughness: 0.84 })
	const metal = new THREE.MeshStandardMaterial({ color: 0x718196, emissive: 0x1a2737, metalness: 0.28, roughness: 0.48 })
	const edge = new THREE.MeshStandardMaterial({ color: 0xa9b4c7, metalness: 0.27, roughness: 0.41 })
	const sill = new THREE.MeshStandardMaterial({ color: 0x85869a, roughness: 0.64 })
	const hood = new THREE.MeshPhongMaterial({ color: 0x39447a, emissive: 0x0a1030, specular: 0x39446b, shininess: 32 })
	const lampGlass = new THREE.MeshBasicMaterial({ color: 0x8ccfff, toneMapped: false })
	const backing = new THREE.MeshBasicMaterial({ color: 0x111829 })
	const diffuser = new THREE.MeshBasicMaterial({ fog: false, color: 0xeef3fb, map: paintedStrip([
		[0, "#667e9b"], [0.07, "#a5bace"], [0.24, "#d4e2e8"], [0.48, "#c0d9e1"],
		[0.72, "#a0cad7"], [0.91, "#87adbf"], [1, "#667e99"],
	], true) })
	const ribbon = new THREE.MeshBasicMaterial({ fog: false, color: 0xe6e9f1, map: paintedStrip([
		[0, "#0b0e1c"], [0.23, "#111731"], [0.41, "#243172"], [0.488, "#374798"],
		[0.495, "#b4c6e3"], [0.51, "#d1d9e5"], [0.735, "#b9ccdd"],
		[0.75, "#9eafd0"], [0.758, "#35478c"], [1, "#1e2a62"],
	], false) })
	const coating = glassReflection(probe)
	const spill = windowSpill()
	const start = -length / 2
	const end = length / 2
	add(new THREE.PlaneGeometry(length, 8.86).translate(0, 3.90, -0.31), backing)
	add(new THREE.PlaneGeometry(length - 0.14, 4.25).translate(0, 6.14, -0.055), ribbon)
	// Only the upper strip is a display. The lower glazing reflects the physical room.
	const ribbonInk = new THREE.MeshBasicMaterial({ map: readout, fog: false, transparent: true, depthWrite: false })
	add(new THREE.PlaneGeometry(length - 0.26, 1.06).translate(0, 5.60, -0.050), ribbonInk)
	add(new THREE.PlaneGeometry(length - 0.10, 2.64).translate(0, 2.06, -0.22), diffuser)
	add(new THREE.PlaneGeometry(length, 2.24).rotateX(-Math.PI / 2).translate(0, 0.545, 1.55), spill)
	box(gasket, 0, 3.25, 0.01, length, 0.14, 0.38)
	box(gasket, 0, 0.79, 0.02, length, 0.17, 0.42)
	rail(gasket, start, end, [[-0.20, 0.83], [0.38, 0.83], [0.43, 0.73], [0.43, 0.39], [-0.20, 0.39]])
	for (let i = 0; i < bays; i++) {
		const x = start + i * pitch
		// Each sill has an upstand against the glass and a separate sloping return towards the walkway.
		rail(sill, x + 0.019, x + pitch - 0.019, [[-0.09, 1.05], [0.065, 1.04], [0.19, 0.87],
			[0.43, 0.76], [0.45, 0.71], [0.45, 0.62], [-0.09, 0.62]])
		box(edge, x + pitch / 2, 0.697, 0.451, pitch - 0.044, 0.015, 0.014)
		add(new THREE.PlaneGeometry(pitch - 0.058, 2.31).translate(x + pitch / 2, 2.12, -0.026), coating)
	}
	for (let i = 0; i <= bays; i++) {
		const x = start + i * pitch
		// Glazing gaskets, a hollow mullion, and its narrow pressure cap sit at different depths.
		box(gasket, x, 2.05, -0.044, 0.102, 2.50, 0.30)
		box(metal, x, 2.02, 0.086, 0.071, 2.55, 0.17)
		box(edge, x, 2.02, 0.17, 0.052, 2.55, 0.014)
		// Slits along the sloped canopy form two receding rows when seen from the bridge.
		if (i > 0 && i < bays) {
			const slope = -Math.atan2(0.14, 0.83)
			add(new THREE.PlaneGeometry(0.112, 0.70).rotateX(slope).translate(x, 4.09, 0.209), gasket)
			add(new THREE.PlaneGeometry(0.055, 0.58).rotateX(slope).translate(x, 4.09, 0.213), lampGlass)
		}
	}
	for (let i = 0; i < bays; i += 4) {
		const x = start + i * pitch + 0.012
		const stop = start + Math.min(i + 4, bays) * pitch - 0.012
		rail(hood, x, stop, [[-0.15, 4.63], [0.055, 4.61], [0.13, 4.52], [0.27, 3.69],
			[0.43, 3.46], [0.44, 3.38], [0.30, 3.32], [-0.15, 3.32]])
		box(metal, (x + stop) / 2, 3.315, 0.278, stop - x, 0.012, 0.045)
	}
	for (const [material, parts] of batches) {
		const mesh = new THREE.Mesh(mergeGeometries(parts)!, material)
		if (material === diffuser) mesh.name = "gallery-windows"
		if (material === ribbonInk) mesh.name = "gallery-display"
		if (material === lampGlass) mesh.name = "gallery-lamps"
		if (material !== coating && material !== spill && material !== ribbonInk) mesh.layers.enable(GLAZING_REFLECTION_LAYER)
		wall.add(mesh)
		for (const geometry of parts) geometry.dispose()
	}
	wall.add(upperWallReturn(length, 8.30))
	const left = wall
	const right = wall.clone()
	for (const [group, side] of [[left, "left"], [right, "right"]] as const) {
		group.name = `room-wall-${side}`
		for (const child of group.children) if (child.name) child.name += `-${side}`
	}
	left.position.set(-9.30, 0, (rear + front) / 2)
	right.position.set(9.30, 0, (rear + front) / 2)
	left.rotation.y = Math.PI / 2
	right.rotation.y = -Math.PI / 2
	return [left, right]
}
