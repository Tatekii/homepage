import * as THREE from "three"
import { modelMeterFraction } from "../sandbox/LocalModelClient"
import { CommandCrew } from "./commandCrew"
import { CommandDisplays } from "./commandDisplays"
import { CommandLighting } from "./commandLighting"
import { createTerminalGlass } from "./terminalGlass"
import { buildCeiling, buildGalleryWalls, GLAZING_REFLECTION_LAYER, upperWallReturn } from "./commandGalleryWalls"
import { BridgeLift } from "./bridgeLift"
import { createMagiIndicator, getMagiStates, MAGI_ROLES, type MagiRole, type MagiIndicator } from "./magiIndicators"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import { type ModuleSlotId } from "../thread/ThreadGraph"
import {
	buildCommandBasin,
	buildCommandTower,
	buildViceConsoleBay,
	type DeskMeters,
	makeHeatTerrainMaterial,
} from "./nervBuilders"

// Each column holds a recorded transfer across the module lanes. The last column
// is reserved for the current gates, even before the first visitor command.
const TRACE_COLUMNS = 16
const TRACE_LANES: Record<ModuleSlotId, number> = { context: 0, "soc-core": 1, vfs: 2, sandbox: 3, worker: 4, scene: 5 }
const rowCount = Object.keys(TRACE_LANES).length
const elapsedFraction = (ms = 0) => Math.min(1, Math.log1p(Math.max(0, ms)) / Math.log1p(2000))

/** Folded perimeter flange and deep inner reveal. The opening is clear through the frame. */
function screenSurround(width: number, height: number, lip: number, depth: number): THREE.BufferGeometry {
	const vertices: number[] = [], colors: number[] = []
	const sections = [[lip, 0.012], [lip * 0.72, depth], [lip * 0.25, depth], [0, 0.035]]
	const wallColors = [0x555b69, 0x747988, 0x343846]
	const corners = (margin: number, z: number) => {
		const x = width / 2 + margin, y = height / 2 + margin
		return [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]
	}
	for (let ring = 0; ring < sections.length - 1; ring++) {
		const a = corners(sections[ring][0], sections[ring][1])
		const b = corners(sections[ring + 1][0], sections[ring + 1][1])
		const tone = new THREE.Color(wallColors[ring])
		for (let side = 0; side < 4; side++) {
			const next = (side + 1) % 4
			for (const p of [a[side], a[next], b[next], a[side], b[next], b[side]]) {
				vertices.push(...p)
				colors.push(tone.r, tone.g, tone.b)
			}
		}
	}
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3))
	geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3))
	geometry.computeVertexNormals()
	return geometry
}

/** Broad sheet-metal bays and a folded return where each longitudinal wall meets the end. */
function endWallShell(cladding: THREE.Material, front: boolean): THREE.Group {
	const wall = new THREE.Group()
	wall.name = front ? "room-wall-front" : "room-wall-rear"
	wall.position.z = front ? 12 : -14.65
	wall.rotation.y = front ? Math.PI : 0
	const bottom = front ? -0.53 : -0.52
	const top = front ? 9.97 : 8.28
	const backing = new THREE.Mesh(new THREE.PlaneGeometry(18.6, top - bottom), cladding)
	backing.position.y = (top + bottom) / 2
	wall.add(backing, upperWallReturn(18.6, top))
	const paint = new THREE.MeshStandardMaterial({ color: 0x262d3c, roughness: 0.91, metalness: 0.13 })
	const folded = new THREE.MeshStandardMaterial({ color: 0x414758, roughness: 0.82, metalness: 0.20 })
	const plane = new THREE.PlaneGeometry(1, 1)
	for (const side of [-1, 1]) {
		// The dark backing shows through the open joints between the large cladding sheets.
		for (const [inner, outer] of [[0.035, 4.30], [4.34, 8.80]]) {
			for (const [low, high] of [[bottom + 0.08, front ? 1.85 : 3.35], [front ? 1.90 : 3.40, top - 0.11]]) {
				const plate = new THREE.Mesh(plane, paint)
				plate.scale.set(outer - inner, high - low, 1)
				plate.position.set(side * (outer + inner) / 2, (low + high) / 2, 0.008)
				wall.add(plate)
			}
		}
		// At the gallery glazing and canopy lines the corner reveals a short horizontal joint.
		const dz = 0.62, dx = 0.49
		for (const [low, high] of [[bottom + 0.03, 0.82], [0.85, 3.26], [3.30, 5.53], [5.57, top]]) {
			const jamb = new THREE.Mesh(plane, folded)
			jamb.rotation.y = -side * Math.atan2(dz, dx)
			jamb.scale.set(Math.hypot(dx, dz), high - low, 1)
			jamb.position.set(side * (9.30 - dx / 2), (low + high) / 2, dz / 2)
			wall.add(jamb)
		}
	}
	return wall
}

/** Four recessed picture windows share one sky, sampled at their positions on the rear wall. */
function buildRearScreens(cladding: THREE.Material, texture: THREE.Texture): THREE.Group {
	const wall = endWallShell(cladding, false)

	const skyMaterial = new THREE.MeshBasicMaterial({ map: texture })
	const frame = screenSurround(4.02, 1.54, 0.145, 0.18)
	const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.23, roughness: 0.80 })
	for (const side of [-1, 1]) {
		for (const [offset, y] of [[3.37, 7.14], [5.70, 5.10]]) {
			const x = side * offset
			const bezel = new THREE.Mesh(frame, metal)
			bezel.position.set(x, y, 0)
			wall.add(bezel)
			const pane = new THREE.PlaneGeometry(4.02, 1.54)
			const uv = pane.attributes.uv
			for (let i = 0; i < uv.count; i++) {
				uv.setXY(i, 0.5 + (x + pane.attributes.position.getX(i)) / 18.6,
					(y + pane.attributes.position.getY(i) - 4.05) / 4.20)
			}
			const display = new THREE.Mesh(pane, skyMaterial)
			display.position.set(x, y, 0.035)
			wall.add(display)
		}
	}
	return wall
}

function buildFrontWall(cladding: THREE.Material, glass: ReturnType<typeof createTerminalGlass>): THREE.Group {
	const wall = endWallShell(cladding, true)
	const { width, height } = glass.geometry.parameters
	const cabinet = new THREE.Group()
	cabinet.name = "terminal"
	// The sill sits above the basin floor; wall-local +Z faces the command bridge.
	cabinet.position.set(0, 3.25, 0.27)
	cabinet.rotation.x = THREE.MathUtils.degToRad(-3)
	const chassis = new THREE.Mesh(new THREE.BoxGeometry(width + 0.32, height + 0.32, 0.52),
		new THREE.MeshStandardMaterial({ color: 0x222836, roughness: 0.86 }))
	chassis.position.z = -0.26
	const bezel = new THREE.Mesh(screenSurround(width, height, 0.16, 0.11),
		new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.22, roughness: 0.76 }))
	glass.position.z = 0.036
	cabinet.add(chassis, bezel, glass)
	wall.add(cabinet)
	return wall
}

export class NervRoom {
	readonly scene = new THREE.Scene()
	readonly crew: CommandCrew
	readonly lighting: CommandLighting
	readonly lift: BridgeLift
	readonly holograms
	readonly refreshGlazing: () => void
	private readonly terminalGlass: ReturnType<typeof createTerminalGlass>
	private readonly glazingTarget = new THREE.WebGLCubeRenderTarget(128, {
		generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
	})
	private readonly instruments: Record<MagiRole, MagiIndicator>
	private readonly deskMeters: DeskMeters = { model: [], context: [], tools: [] }
	private readonly traceField = new THREE.DataTexture(new Uint8Array(TRACE_COLUMNS * rowCount * 4), TRACE_COLUMNS, rowCount)

	constructor(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, displays: CommandDisplays, toonMap: THREE.DataTexture) {
		this.scene.fog = new THREE.FogExp2(0x0c1020, 0.019)
		this.crew = new CommandCrew(toonMap)
		const stations = displays.stations
		this.instruments = {
			model: createMagiIndicator(stations.model),
			context: createMagiIndicator(stations.context),
			tools: createMagiIndicator(stations.tools),
		}

		// ── Calibrated Gainax Basin, Wide Flanking Walkways & Lighting Baffles ──
		const basin = buildCommandBasin(toonMap)
		this.scene.add(basin)

		const probe = new THREE.CubeCamera(0.10, 64, this.glazingTarget)
		probe.position.set(0, 3.5, -1.3)
		probe.layers.set(GLAZING_REFLECTION_LAYER)
		const [leftWall, rightWall] = buildGalleryWalls(probe, displays.ribbon)
		const cladding = new THREE.MeshBasicMaterial({ color: 0x10182a })
		const rearWall = buildRearScreens(cladding, displays.rear)
		displays.main.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
		this.terminalGlass = createTerminalGlass(16.6, 6.8, displays.main)
		const frontWall = buildFrontWall(cladding, this.terminalGlass)
		this.scene.add(leftWall, rightWall, rearWall, frontWall, buildCeiling())
		this.lighting = new CommandLighting(this.scene, { leftWall, rightWall, rearWall, frontWall })
		this.lift = new BridgeLift(toonMap)
		const tower = buildCommandTower(toonMap, this.instruments, this.crew, this.lift, displays.chart)
		tower.position.set(0, -0.52, -8.65)
		this.scene.add(tower)

		// Yaw aims the front (+Z) at the chart table. Pitch sets each display's rake.
		const chartTable = tower.localToWorld(new THREE.Vector3(0, 6.48, 0.23))
		const faceBridge = (screen: THREE.Object3D, pitch: number) => {
			const yaw = Math.atan2(chartTable.x - screen.position.x, chartTable.z - screen.position.z)
			screen.rotation.set(THREE.MathUtils.degToRad(pitch), yaw, 0, "YXZ")
		}

		// The clipped upper field shares the bridge axis. Its lower edge clears the terminal bezel.
		const diamondWall = new THREE.Mesh(
			new THREE.PlaneGeometry(14.8, 3.7),
			new THREE.MeshBasicMaterial({
				map: displays.diamond,
				opacity: 0.80,
				fog: false,
				transparent: true,
				depthWrite: false,
			}),
		)
		diamondWall.position.set(0, 8.77, 10.75)
		faceBridge(diamondWall, -8)
		this.scene.add(diamondWall)

		// ── Iconic Slanted Amber Holographic Coordinate Matrix Hanging Over Center-Back Pit (Ref #1) ──
		const gridGeometry = new THREE.PlaneGeometry(4.6, 5.8)
		const holoGrid = new THREE.Mesh(
			gridGeometry,
			new THREE.MeshBasicMaterial({
				map: displays.grid,
				transparent: true,
				opacity: 0.78,
				fog: false,
				side: THREE.DoubleSide,
				depthWrite: false,
			}),
		)
		holoGrid.position.set(-3.65, 5.75, 4.1)
		faceBridge(holoGrid, -25)
		this.scene.add(holoGrid)

		this.scene.add(buildViceConsoleBay(-6.48, 8.6, this.instruments, toonMap, this.crew, chartTable, this.deskMeters))
		this.scene.add(buildViceConsoleBay(6.48, 8.6, this.instruments, toonMap, this.crew, chartTable, this.deskMeters))

		// ── Calibrated Central Tactile Projections (Orange-Red Contour Heat Slice + Emerald Vector Terrain) ──
		const heatGeo = new THREE.PlaneGeometry(8.3, 6.2, 80, 64)
		const hPos = heatGeo.attributes.position
		for (let i = 0; i < hPos.count; i++) {
			const hx = hPos.getX(i)
			const hy = hPos.getY(i)
			hPos.setZ(i, Math.cos(hx * 0.85 + Math.sin(hy * 1.5)) * Math.sin(hy * 1.35) * 0.24
				+ Math.sin(hx * 2.9 - hy * 2.1) * 0.08 + Math.cos(hx * 6.2 + hy * 3.6) * 0.035)
		}
		heatGeo.computeVertexNormals()
		this.traceField.minFilter = this.traceField.magFilter = THREE.LinearFilter
		const heatSlab = new THREE.Mesh(heatGeo, makeHeatTerrainMaterial(this.traceField))
		heatSlab.name = "Tool latency contours"
		// The far edge stays below the terminal transcript when viewed down the bridge axis.
		heatGeo.scale(1.14, 1, 1)
		heatSlab.position.set(chartTable.x, 2.20, 3.25)
		faceBridge(heatSlab, -76)
		this.scene.add(heatSlab)

		// Keep the low survey layer inside the clear span between the two balcony noses.
		const terrainGeo = new THREE.PlaneGeometry(7.1, 6.3, 48, 32)
		const tPos = terrainGeo.attributes.position
		for (let i = 0; i < tPos.count; i++) {
			const tx = tPos.getX(i)
			const ty = tPos.getY(i)
			tPos.setZ(i, Math.sin(tx * 1.1) * Math.cos(ty * 1.7) * 0.16 + Math.sin(tx * 2.2 + ty * 1.3) * 0.06)
		}
		terrainGeo.computeVertexNormals()
		// Draw the survey rows and columns without triangulation diagonals.
		const lines: number[] = []
		const { widthSegments, heightSegments } = terrainGeo.parameters
		for (let row = 0; row <= heightSegments; row++) {
			for (let col = 0; col <= widthSegments; col++) {
				const i = row * (widthSegments + 1) + col
				if (col < widthSegments) lines.push(i, i + 1)
				if (row < heightSegments) lines.push(i, i + widthSegments + 1)
			}
		}
		terrainGeo.setIndex(lines)
		const terrainMesh = new THREE.LineSegments(terrainGeo, new THREE.ShaderMaterial({
			uniforms: { trace: { value: this.traceField } },
			transparent: true, depthWrite: false,
			vertexShader: `
				uniform sampler2D trace;
				varying vec3 signal;
				void main() {
					signal = texture2D(trace, uv).rgb;
					float elevation = position.z + 0.74 * signal.r + 0.19 * signal.g;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, elevation, 1.0);
				}`,
			fragmentShader: `
				varying vec3 signal;
				void main() {
					vec3 ink = mix(vec3(0.16, 0.77, 0.30), vec3(0.42, 1.0, 0.75), signal.r);
					ink = mix(ink, vec3(1.0, 0.19, 0.12), signal.b);
					gl_FragColor = vec4(ink, 0.58 + 0.4 * signal.r);
					#include <colorspace_fragment>
				}`,
		}))
		terrainMesh.name = "Module traffic survey"
		this.holograms = { grid: holoGrid, diamond: diamondWall, heat: heatSlab, traffic: terrainMesh }
		for (const [id, screen] of Object.entries(this.holograms)) screen.name = id

		terrainMesh.position.set(chartTable.x, 0.87, 4.95)
		faceBridge(terrainMesh, -83)
		this.scene.add(terrainMesh)

		// Only the fixed architectural masses cast shadows. One shadow pass suffices for every camera.
		this.scene.traverse(part => {
			if (part instanceof THREE.Mesh && part.geometry.type === "ExtrudeGeometry") {
				part.castShadow = true
				part.receiveShadow = true
			}
			if (part instanceof THREE.DirectionalLight || part instanceof THREE.HemisphereLight) {
				part.layers.enable(GLAZING_REFLECTION_LAYER)
			}
		})
		// The coated windows reflect the room and the large projections. Tiny console faces
		// and moving personnel are below the probe's resolution at this distance.
		for (const surface of [basin, frontWall, rearWall, holoGrid, diamondWall, heatSlab, terrainMesh]) {
			surface.traverse(part => part.layers.enable(GLAZING_REFLECTION_LAYER))
		}
		tower.traverse(part => {
			if (part instanceof THREE.Mesh && part.geometry instanceof THREE.ExtrudeGeometry &&
				(part.geometry.parameters.options.depth ?? 0) >= 0.40) part.layers.enable(GLAZING_REFLECTION_LAYER)
		})
		this.lift.casing.layers.enable(GLAZING_REFLECTION_LAYER)
		this.refreshGlazing = () => {
			this.lighting.updateCutaway(0, 0)
			probe.update(renderer, this.scene)
			this.lighting.updateCutaway(camera.position.x, camera.position.z)
			renderer.shadowMap.needsUpdate = true
		}
	}

	updateView(camera: THREE.PerspectiveCamera) {
		this.lighting.updateCutaway(camera.position.x, camera.position.z)
	}

	updateTrace(snap: TraceSnapshot) {
		const states = getMagiStates(snap)
		for (const role of MAGI_ROLES) this.instruments[role].setState(states[role])
		this.updateProjectionData(snap)
	}

	updateTime(seconds: number, animate: boolean) {
		MAGI_ROLES.forEach((role, i) => this.instruments[role].setTime(seconds + i * 0.73, animate))
	}

	private updateProjectionData(snap: TraceSnapshot): void {
		const cells = this.traceField.image.data as Uint8Array
		cells.fill(0)
		function write(column: number, lane: number, traffic: number, duration = 0, fault = false) {
			const i = (lane * TRACE_COLUMNS + column) * 4
			cells[i] = Math.round(255 * traffic)
			cells[i + 1] = Math.round(255 * duration)
			cells[i + 2] = fault ? 255 : 0
		}
		const history = snap.events.slice(-(TRACE_COLUMNS - 1))
		for (const [i, event] of history.entries()) {
			const x = Math.round(i * (TRACE_COLUMNS - 2) / Math.max(1, history.length - 1))
			const from = TRACE_LANES[event.fromModule], to = TRACE_LANES[event.toModule]
			for (let lane = Math.min(from, to); lane <= Math.max(from, to); lane++) write(x, lane, 0.38)
			write(x, TRACE_LANES[event.moduleId], 1, elapsedFraction(event.latencyMs), !!event.isError || event.status === "error")
		}
		const { model, sandbox, probe } = snap.gate
		const liveColumn = TRACE_COLUMNS - 1
		// Unknown Content-Length uses an absolute, logarithmic KiB meter (full scale 1 GiB).
		// A generating model instead measures the number of tokens used in its current budget.
		const transfer = model.transfer
		const modelLevel = modelMeterFraction(model) ?? (transfer ? Math.log2(1 + transfer.loaded / 1024) / 20 : 0)
		const level = {
			model: THREE.MathUtils.clamp(modelLevel, 0, 1), context: Math.min(1, snap.contextCount / 16),
			tools: Math.min(1, snap.events.filter(e => e.phase === "act").length / 8),
		}
		write(liveColumn, TRACE_LANES.context, level.context)
		write(liveColumn, TRACE_LANES["soc-core"], level.model, level.model, model.phase === "error")
		write(liveColumn, TRACE_LANES.sandbox, probe === "iframe" || sandbox === "ready" ? 1 : 0, 0, sandbox === "error")
		write(liveColumn, TRACE_LANES.worker, probe === "worker" ? 1 : 0)
		this.traceField.needsUpdate = true

		// Two physical needles per station: transfer/tokens, context or calls, and the
		// last measured duration on that circuit. Most short calls occupy the lower scale.
		const latency = { model: 0, context: 0, tools: 0 }
		for (const event of snap.events) {
			const role = event.moduleId === "soc-core" ? "model" : event.moduleId === "context" ? "context" : "tools"
			if (event.latencyMs !== undefined) latency[role] = elapsedFraction(event.latencyMs)
		}
		for (const role of MAGI_ROLES) {
			for (const meter of this.deskMeters[role]) {
				meter.level.rotation.z = 2.35 - 4.70 * level[role]
				meter.latency.rotation.z = 2.35 - 4.70 * latency[role]
			}
		}
	}

	dispose() {
		this.crew.dispose()
		this.lift.dispose()
		for (const role of MAGI_ROLES) this.instruments[role].dispose()
		this.terminalGlass.geometry.dispose()
		this.terminalGlass.material.dispose()
		this.traceField.dispose()
		this.glazingTarget.dispose()
	}
}
