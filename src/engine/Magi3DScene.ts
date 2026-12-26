import * as THREE from "three"
import { modelMeterFraction } from "../sandbox/LocalModelClient"
import { CommandCrew } from "./commandCrew"
import { CommandDisplays } from "./commandDisplays"
import { CommandLighting } from "./commandLighting"
import { SceneGraph } from "./SceneGraph"
import { createTerminalGlass } from "./terminalGlass"
import { buildGalleryWalls, GLAZING_REFLECTION_LAYER, upperWallReturn } from "./commandGalleryWalls"
import { BridgeLift } from "./bridgeLift"
import { createMagiIndicator, getMagiStates, MAGI_ROLES, type MagiRole, type MagiIndicator } from "./magiIndicators"
import { COMMAND_VIEW_IDS, getCommandView, type CommandView } from "./commandViews"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { AgentSimulator, TraceSnapshot } from "../agent/AgentSimulator"
import { toLoopPhase, type LoopPhase, type ModuleSlotId } from "../thread/ThreadGraph"
import { CREW_GROUPS, CREW_TASKS, LIGHTING_MODES, PROJECTION_LAYERS,
	type CommandStage, type ProjectionLayer, type SceneAction, type SceneResult, type SceneSnapshot, type StageCallbacks } from "./CommandStage"
import {
	COL_BG,
	buildCommandBasin,
	buildCommandTower,
	buildViceConsoleBay,
	type DeskMeters,
	makeHeatTerrainMaterial,
	makeToonGradient,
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

/** The hall runs along Z, from the rear bridge (−Z) to the vice command bays (+Z). */
export class Magi3DScene implements CommandStage {
	private readonly renderer: THREE.WebGLRenderer
	private readonly scene: THREE.Scene
	private readonly camera: THREE.PerspectiveCamera
	private readonly controls: OrbitControls
	private readonly resizeObserver: ResizeObserver | null = null
	private readonly toonMap: THREE.DataTexture

	private rafId: number | null = null
	private running = false
	private lastTick = 0
	private cw = 912
	private ch = 800
	private lastSnap: TraceSnapshot | null = null

	private readonly homeView: CommandView
	private view: CommandView

	private readonly displays: CommandDisplays
	private readonly terminalGlass: ReturnType<typeof createTerminalGlass>
	private readonly lighting: CommandLighting
	private readonly graph: SceneGraph
	private readonly glazingTarget = new THREE.WebGLCubeRenderTarget(128, {
		generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
	})
	private readonly refreshGlazing: () => void
	private readonly crew: CommandCrew
	private readonly lift: BridgeLift
	private readonly instruments: Record<MagiRole, MagiIndicator>
	private readonly deskMeters: DeskMeters = { model: [], context: [], tools: [] }
	private readonly traceField = new THREE.DataTexture(new Uint8Array(TRACE_COLUMNS * rowCount * 4), TRACE_COLUMNS, rowCount)
	private readonly holograms: Record<Exclude<ProjectionLayer, "all">, THREE.Object3D>
	private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
	private readonly press = new THREE.Vector2()
	private readonly picker = new THREE.Raycaster()
	private livePhase: LoopPhase = "idle"
	private fault = false

	constructor(
		private readonly container: HTMLElement,
		private readonly simulator: Pick<AgentSimulator, "consumeDirty" | "getSnapshot">,
		private readonly callbacks: StageCallbacks = {},
	) {
		this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" })
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
		this.renderer.setClearColor(COL_BG, 1)
		this.renderer.shadowMap.enabled = true
		this.renderer.shadowMap.type = THREE.PCFShadowMap
		this.renderer.shadowMap.autoUpdate = false
		this.renderer.shadowMap.needsUpdate = true
		this.renderer.domElement.style.width = "100%"
		this.renderer.domElement.style.height = "100%"
		this.renderer.domElement.style.display = "block"
		this.renderer.domElement.style.cursor = "grab"

		this.scene = new THREE.Scene()
		this.scene.fog = new THREE.FogExp2(0x0c1020, 0.019)

		this.cw = Math.max(container.clientWidth || 912, 1)
		this.ch = Math.max(container.clientHeight || 800, 1)
		const requestedView = container.dataset.view ?? new URLSearchParams(window.location.search).get("view")
		this.homeView = getCommandView(requestedView ?? (this.cw < 660 && this.ch > this.cw ? "tower" : "hall"))
		this.view = this.homeView
		this.camera = new THREE.PerspectiveCamera(this.homeView.fov, this.cw / this.ch, 0.04, 120)
		this.camera.position.set(...this.view.eye)

		this.controls = new OrbitControls(this.camera, this.renderer.domElement)
		this.controls.enableDamping = true
		this.controls.dampingFactor = 0.08
		this.controls.target.set(...this.view.target)
		this.setCameraBounds()
		this.controls.maxPolarAngle = Math.PI * 0.55
		this.controls.addEventListener("start", () => {
			this.renderer.domElement.style.cursor = "grabbing"
		})
		this.controls.addEventListener("end", () => {
			this.renderer.domElement.style.cursor = "grab"
		})

		this.toonMap = makeToonGradient()

		this.crew = new CommandCrew(this.toonMap)
		this.displays = new CommandDisplays()
		const stations = this.displays.stations
		this.instruments = {
			model: createMagiIndicator(stations.model),
			context: createMagiIndicator(stations.context),
			tools: createMagiIndicator(stations.tools),
		}

		// ── Calibrated Gainax Basin, Wide Flanking Walkways & Lighting Baffles ──
		const basin = buildCommandBasin(this.toonMap)
		this.scene.add(basin)

		const probe = new THREE.CubeCamera(0.10, 64, this.glazingTarget)
		probe.position.set(0, 3.5, -1.3)
		probe.layers.set(GLAZING_REFLECTION_LAYER)
		const [leftWall, rightWall] = buildGalleryWalls(probe, this.displays.ribbon)
		const cladding = new THREE.MeshBasicMaterial({ color: 0x10182a })
		const rearWall = buildRearScreens(cladding, this.displays.rear)
		this.displays.main.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
		this.terminalGlass = createTerminalGlass(16.6, 6.8, this.displays.main)
		const frontWall = buildFrontWall(cladding, this.terminalGlass)
		this.scene.add(leftWall, rightWall, rearWall, frontWall)
		this.lighting = new CommandLighting(this.scene, { leftWall, rightWall, rearWall, frontWall })
		this.lift = new BridgeLift(this.toonMap)
		const tower = buildCommandTower(this.toonMap, this.instruments, this.crew, this.lift, this.displays.chart)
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
				map: this.displays.diamond,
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
				map: this.displays.grid,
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

		this.scene.add(buildViceConsoleBay(-6.48, 8.6, this.instruments, this.toonMap, this.crew, chartTable, this.deskMeters))
		this.scene.add(buildViceConsoleBay(6.48, 8.6, this.instruments, this.toonMap, this.crew, chartTable, this.deskMeters))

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
		this.graph = new SceneGraph(this.scene, this.camera, this.controls, this.toonMap)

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
			probe.update(this.renderer, this.scene)
			this.lighting.updateCutaway(this.camera.position.x, this.camera.position.z)
			this.renderer.shadowMap.needsUpdate = true
		}
		this.container.appendChild(this.renderer.domElement)
		this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLoss)
		this.renderer.domElement.addEventListener("webglcontextrestored", this.refreshGlazing)
		this.renderer.domElement.addEventListener("pointerdown", this.handlePress)
		this.renderer.domElement.addEventListener("pointerup", this.handleRelease)
		this.handleResize()
		if (typeof ResizeObserver !== "undefined") {
			this.resizeObserver = new ResizeObserver(() => this.handleResize())
			this.resizeObserver.observe(this.container)
		}
		window.addEventListener("resize", this.handleResize, { passive: true })
	}

	private handleContextLoss = (event: Event): void => {
		event.preventDefault()
		this.callbacks.onContextLost?.()
	}

	private handleResize = (): void => {
		this.cw = Math.max(this.container.clientWidth || 912, 1)
		this.ch = Math.max(this.container.clientHeight || 800, 1)
		this.camera.aspect = this.cw / this.ch
		this.camera.zoom = Math.min(1, this.camera.aspect / this.view.aspect)
		this.camera.updateProjectionMatrix()
		this.renderer.setSize(this.cw, this.ch, false)
	}

	private handlePress = (event: PointerEvent): void => {
		this.press.set(event.clientX, event.clientY)
	}

	private handleRelease = (event: PointerEvent): void => {
		if (event.button !== 0 || Math.hypot(event.clientX - this.press.x, event.clientY - this.press.y) > 5) return
		const rect = this.renderer.domElement.getBoundingClientRect()
		const pointer = new THREE.Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height)
		this.picker.setFromCamera(pointer, this.camera)
		const call = this.picker.intersectObject(this.lift.callTarget, false)[0]
		if (!call) return
		// Only test occlusion when the pointer hits the lift call panel.
		const solids: THREE.Mesh[] = []
		this.scene.traverseVisible(part => {
			if (!(part instanceof THREE.Mesh) || part === this.lift.callTarget) return
			const materials = Array.isArray(part.material) ? part.material : [part.material]
			if (materials.some(m => m.visible && m.depthWrite && !m.transparent)) solids.push(part)
		})
		const nearest = this.picker.intersectObjects(solids, false)[0]
		if (!nearest || call.distance <= nearest.distance + 0.025) {
			this.lift.activate()
		}
	}

	private applyTrace(snap: TraceSnapshot): void {
		this.displays.update(snap)
		this.updateProjectionData(snap)
		const latest = snap.events.at(-1)
		this.livePhase = latest ? toLoopPhase(latest) : "idle"
		const states = getMagiStates(snap)
		for (const role of MAGI_ROLES) this.instruments[role].setState(states[role])
		this.fault = Boolean(latest?.isError || latest?.status === "error" || snap.gate.sandbox === "error" || snap.gate.model.phase === "error")
		this.callbacks.onTraceUpdate?.(snap)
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

	public start(): void {
		if (this.running) return
		this.running = true
		this.lastTick = performance.now()
		this.tick(this.lastTick)
	}

	private tick = (now: number): void => {
		if (!this.running) return
		this.rafId = requestAnimationFrame(this.tick)
		const elapsed = Math.max(0, (now - this.lastTick) * 0.001)
		const dt = Math.min(elapsed, 0.1)
		this.lastTick = now

		const previous = this.lastSnap
		if (this.simulator.consumeDirty() || !this.lastSnap) {
			this.lastSnap = this.simulator.getSnapshot()
			this.applyTrace(this.lastSnap)
		}
		const snap = this.lastSnap
		const frame = this.callbacks.readTerminal?.()
		if (frame) this.displays.updateTerminal(frame, snap.gate)
		// The reflection samples the newly painted glass only when the runtime settles.
		if (snap !== previous && (!previous || (!snap.running && !snap.replaying && (previous.events.at(-1) !== snap.events.at(-1) ||
			previous.gate.sandbox !== snap.gate.sandbox || previous.gate.model.phase !== snap.gate.model.phase)))) this.refreshGlazing()

		this.controls.update()
		const previousLiftState = this.lift.state
		this.lift.update(elapsed, this.reducedMotion.matches)
		if (previousLiftState !== this.lift.state && this.lastSnap) this.callbacks.onTraceUpdate?.(this.lastSnap)
		const moving = (snap.running || snap.replaying) && !snap.pausedNextLabel
		this.crew.update(this.reducedMotion.matches ? 0 : dt, moving ? this.livePhase : "idle", this.fault)
		this.lighting.updateCutaway(this.camera.position.x, this.camera.position.z)
		MAGI_ROLES.forEach((role, i) => this.instruments[role].setTime(now / 1000 + i * 0.73, !this.reducedMotion.matches))
		this.renderer.render(this.scene, this.camera)
	}

	private setCameraBounds(): void {
		// Even a close-up or the overhead view needs room to move in both directions.
		const distance = this.controls.getDistance()
		this.controls.minDistance = Math.min(6, distance / 2)
		this.controls.maxDistance = Math.max(30, distance * 1.5)
	}

	public showView(id: string): boolean {
		const view = getCommandView(id)
		if (view.id !== id) return false
		this.view = view
		// Clear residual orbit damping before applying the calibrated camera.
		this.controls.enableDamping = false
		this.controls.update()
		this.controls.enableDamping = true
		this.camera.position.set(...view.eye)
		this.controls.target.set(...view.target)
		this.setCameraBounds()
		this.camera.fov = view.fov
		this.handleResize()
		this.controls.update()
		return true
	}

	public getSceneSnapshot(): SceneSnapshot {
		const eye = this.camera.position.toArray(), target = this.controls.target.toArray()
		const calibrated = this.camera.fov === this.view.fov && eye.every((v, i) => Math.abs(v - this.view.eye[i]) < 0.001 && Math.abs(target[i] - this.view.target[i]) < 0.001)
		const visible = PROJECTION_LAYERS.filter(key => key !== "all" && this.holograms[key].visible)
		return { renderer: "3d", nodes: this.graph.snapshot(), view: calibrated ? this.view.id : "orbit", camera: { eye, target }, lift: this.lift.state, cabin: this.lift.cabin,
			projection: visible.length === PROJECTION_LAYERS.length - 1 ? "all" : visible.join(", ") || "none",
			lighting: this.lighting.mode, crew: this.crew.read() }
	}

	public executeScene(action: SceneAction): SceneResult {
		let ok = true, text = ""
		switch (action.type) {
			case "edit":
				try {
					text = this.graph.apply(action.edit)
					if (action.edit.op !== "list" && action.edit.op !== "read") {
						this.renderer.shadowMap.needsUpdate = true
						this.lighting.updateCutaway(this.camera.position.x, this.camera.position.z)
					}
				} catch (error) {
					ok = false
					text = error instanceof Error ? error.message : "The scene edit failed."
				}
				break
			case "inspect": break
			case "view":
				if (action.id === "reset") this.resetCamera()
				else if (action.id === "next") {
					const index = COMMAND_VIEW_IDS.indexOf(this.view.id)
					ok = this.showView(COMMAND_VIEW_IDS[(index + 1) % COMMAND_VIEW_IDS.length])
				}
				else ok = this.showView(action.id)
				text = ok ? "Camera · " + this.view.id : "Unknown camera view."
				break
			case "orbit": {
				const angle = action.degrees % 360
				if (!Number.isFinite(angle)) {
					ok = false
					text = "Enter a finite rotation angle in degrees."
					break
				}
				// Apply the full angle before the next tool reads the camera.
				this.controls.enableDamping = false
				this.controls.rotateLeft(-THREE.MathUtils.degToRad(angle))
				this.controls.enableDamping = true
				text = angle === 0 ? "Camera · orientation unchanged"
					: "Camera · orbit " + Math.abs(angle) + "° " + (angle > 0 ? "right" : "left")
				break
			}
			case "zoom": {
				if (!Number.isFinite(action.factor) || action.factor <= 0) {
					ok = false
					text = "Zoom needs a positive scale factor."
					break
				}
				const before = this.controls.getDistance()
				this.controls.dollyIn(1 / action.factor)
				const distance = this.controls.getDistance()
				text = "Camera · zoom " + (before / distance).toFixed(2) + "× · distance " + distance.toFixed(2)
				if (before / action.factor < this.controls.minDistance) text += " · near limit"
				if (before / action.factor > this.controls.maxDistance) text += " · far limit"
				break
			}
			case "lift": {
				const started = this.lift.activate()
				text = started ? "Bridge lift · up." : "Bridge lift already in service · " + this.lift.state + "."
				break
			}
			case "crew":
				ok = (action.group === "all" || CREW_GROUPS.includes(action.group)) && CREW_TASKS.includes(action.task)
				if (ok) this.crew.assign(action.group, action.task, this.lastSnap?.running ? this.livePhase : "idle", this.fault, this.reducedMotion.matches)
				text = ok ? "Crew assignment · " + action.group + " · " + action.task : "Unknown crew group or assignment."
				break
			case "projection":
				ok = PROJECTION_LAYERS.includes(action.layer)
				if (ok) {
					for (const [name, panel] of Object.entries(this.holograms)) panel.visible = action.layer === "all" || name === action.layer
					this.refreshGlazing()
				}
				text = ok ? "Projection · " + action.layer : "Unknown projection layer."
				break
			case "lighting":
				ok = LIGHTING_MODES.includes(action.mode)
				if (ok) { this.lighting.setMode(action.mode); this.refreshGlazing() }
				text = ok ? "Room lighting · " + action.mode : "Unknown lighting mode."
				break
			default: ok = false; text = "Unknown scene action."
		}
		const scene = this.getSceneSnapshot()
		if (action.type === "inspect") {
			if (action.path) scene.nodes?.push(this.graph.resolve(action.path))
			text = "3D · view " + scene.view + " · lift " + scene.lift + " · projection " + scene.projection + " · lighting " + scene.lighting
			text += " · key " + this.graph.resolve("key-light").fields.intensity + " · fog " + this.graph.resolve("room").fields.density
			if (scene.view === "orbit" && scene.camera) text += " · eye " + scene.camera.eye.map(v => v.toFixed(2)).join(", ")
		}
		if (action.type === "inspect" || (ok && action.type === "crew")) {
			for (const crew of scene.crew) {
				if (action.type === "crew" && action.group !== "all" && action.group !== crew.group) continue
				const poses = [crew.working && crew.working + " operating", crew.reporting && crew.reporting + " reporting",
					crew.observing && crew.observing + " observing", crew.walking && crew.walking + " walking"].filter(Boolean).join(", ")
				text += "\n" + crew.group + " ×" + crew.count + " · " + crew.task + " · " + poses
			}
		}
		return { ok, text, scene }
	}

	public callLift(): boolean {
		this.showView("lift")
		this.lift.activate()
		return true
	}

	public resetCamera(): void {
		this.showView(this.homeView.id)
	}

	public dispose(): void {
		this.running = false
		if (this.rafId !== null) cancelAnimationFrame(this.rafId)
		this.resizeObserver?.disconnect()
		window.removeEventListener("resize", this.handleResize)
		this.renderer.domElement.removeEventListener("pointerdown", this.handlePress)
		this.renderer.domElement.removeEventListener("pointerup", this.handleRelease)
		this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLoss)
		this.renderer.domElement.removeEventListener("webglcontextrestored", this.refreshGlazing)
		this.controls.dispose()
		this.graph.dispose()
		this.crew.dispose()
		this.lift.dispose()
		for (const role of MAGI_ROLES) this.instruments[role].dispose()
		this.terminalGlass.geometry.dispose()
		this.terminalGlass.material.dispose()
		this.displays.dispose()
		this.traceField.dispose()
		this.glazingTarget.dispose()
		this.toonMap.dispose()
		this.renderer.dispose()
		if (this.renderer.domElement.parentNode === this.container) {
			this.container.removeChild(this.renderer.domElement)
		}
	}
}
