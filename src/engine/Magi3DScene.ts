import * as THREE from "three"
import { CommandCrew } from "./commandCrew"
import { CommandDisplays } from "./commandDisplays"
import { CommandLighting } from "./commandLighting"
import { buildGalleryWalls, GLAZING_REFLECTION_LAYER, upperWallReturn } from "./commandGalleryWalls"
import { CommandTour } from "./commandTour"
import { BridgeLift } from "./bridgeLift"
import { createMagiIndicator, getMagiStates, MAGI_ROLES, type MagiRole, type MagiIndicator } from "./magiIndicators"
import { getCommandView, type CommandView } from "./commandViews"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { AgentSimulator, TraceSnapshot } from "../agent/AgentSimulator"
import { toLoopPhase, type LoopPhase } from "../thread/ThreadGraph"
import type { CommandStage, StageCallbacks } from "./CommandStage"
import {
	COL_BG,
	buildCommandBasin,
	buildCommandTower,
	buildViceConsoleBay,
	makeDiamondWallTexture,
	makeEmergencyHexTexture,
	makeHeatTerrainMaterial,
	makeHoloGridTexture,
	makeToonGradient,
} from "./nervBuilders"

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
function buildRearScreens(cladding: THREE.Material): THREE.Group {
	const wall = endWallShell(cladding, false)

	const sky = document.createElement("canvas")
	sky.width = 768
	sky.height = 192
	const ctx = sky.getContext("2d")!
	const dusk = ctx.createLinearGradient(0, 0, 0, sky.height)
	for (const [offset, color] of [[0, "#25386b"], [0.38, "#6388bc"], [0.68, "#adc9dc"],
		[0.77, "#d1ced0"], [1, "#697a9b"]] as const) dusk.addColorStop(offset, color)
	ctx.fillStyle = dusk
	ctx.fillRect(0, 0, sky.width, sky.height)
	// Long, low cloud banks carry across the breaks between screens.
	for (const [level, amplitude, phase, color] of [[0.32, 4, 2, "#a9bad538"],
		[0.56, 5, 0, "#c4cddd50"], [0.76, 7, 3, "#8293b0"], [0.89, 4, 6, "#687b99"]] as const) {
		ctx.beginPath()
		for (let x = 0; x <= sky.width; x += 2) {
			const y = level * sky.height + amplitude * (Math.sin(x * 0.016 + phase) +
				0.32 * Math.sin(x * 0.057 - phase) + 0.18 * Math.sin(x * 0.105 + phase))
			if (x === 0) ctx.moveTo(x, y)
			else ctx.lineTo(x, y)
		}
		ctx.lineTo(sky.width, sky.height)
		ctx.lineTo(0, sky.height)
		ctx.fillStyle = color
		ctx.fill()
	}
	// Small separated wisps give the upper screens a sense of distance.
	ctx.fillStyle = "#e1e8f0a0"
	for (const [x, y, w, h] of [[177, 54, 80, 6], [234, 49, 38, 3], [443, 71, 83, 5],
		[547, 44, 46, 4], [59, 114, 69, 4], [616, 106, 81, 5]]) {
		ctx.beginPath()
		ctx.moveTo(x, y)
		ctx.bezierCurveTo(x + w * 0.24, y, x + w * 0.44, y - h * 1.3, x + w * 0.55, y - h)
		ctx.bezierCurveTo(x + w * 0.67, y - h * 1.5, x + w * 0.81, y - h * 0.5, x + w, y - h * 0.7)
		ctx.quadraticCurveTo(x + w * 0.51, y + h * 0.3, x, y)
		ctx.fill()
	}
	const texture = new THREE.CanvasTexture(sky)
	texture.colorSpace = THREE.SRGBColorSpace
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

function buildFrontWall(cladding: THREE.Material): THREE.Group {
	const wall = endWallShell(cladding, true)
	// Leave a slim reveal around the forward projection.
	const frame = new THREE.Mesh(screenSurround(17.00, 7.06, 0.17, 0.12),
		new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.16, roughness: 0.84 }))
	frame.position.y = 5.65
	wall.add(frame)
	return wall
}

/** The hall runs along Z, from the rear bridge (−Z) to the vice command bays (+Z). */
export class Magi3DScene implements CommandStage {
	private readonly renderer: THREE.WebGLRenderer
	private readonly scene: THREE.Scene
	private readonly camera: THREE.PerspectiveCamera
	private readonly controls: OrbitControls
	private readonly tour: CommandTour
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
	private readonly lighting: CommandLighting
	private readonly glazingTarget = new THREE.WebGLCubeRenderTarget(128, {
		generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
	})
	private readonly refreshGlazing: () => void
	private readonly crew: CommandCrew
	private readonly lift: BridgeLift
	private readonly instruments: Record<MagiRole, MagiIndicator>
	private readonly emergencyHexMats: THREE.MeshBasicMaterial[] = []
	private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
	private readonly press = new THREE.Vector2()
	private readonly picker = new THREE.Raycaster()
	private livePhase: LoopPhase = "idle"
	private fault = false

	constructor(
		private readonly container: HTMLElement,
		private readonly simulator: AgentSimulator,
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
		const requestedView = new URLSearchParams(window.location.search).get("view")
		this.homeView = getCommandView(requestedView ?? (this.cw < 660 && this.ch > this.cw ? "tower" : "hall"))
		this.view = this.homeView
		this.camera = new THREE.PerspectiveCamera(this.homeView.fov, this.cw / this.ch, 0.04, 120)
		this.camera.position.set(...this.view.eye)

		this.controls = new OrbitControls(this.camera, this.renderer.domElement)
		this.controls.enableDamping = true
		this.controls.dampingFactor = 0.08
		this.controls.target.set(...this.view.target)
		this.controls.minDistance = Math.min(6, this.camera.position.distanceTo(this.controls.target))
		this.controls.maxDistance = Math.max(30, this.camera.position.distanceTo(this.controls.target))
		this.controls.maxPolarAngle = Math.PI * 0.55
		this.tour = new CommandTour(this.scene, this.camera, this.controls, this.reducedMotion)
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
		const [leftWall, rightWall] = buildGalleryWalls(probe)
		const cladding = new THREE.MeshBasicMaterial({ color: 0x10182a })
		const rearWall = buildRearScreens(cladding)
		const frontWall = buildFrontWall(cladding)
		this.scene.add(leftWall, rightWall, rearWall, frontWall)
		this.lighting = new CommandLighting(this.scene, { leftWall, rightWall, rearWall, frontWall })
		// The forward projection floats off its recessed, dark surround.
		const missionScreen = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 6.8),
			new THREE.MeshBasicMaterial({ map: this.displays.main, transparent: true, opacity: 0.96, fog: false }))
		missionScreen.position.set(0, 5.65, 11.7)
		this.scene.add(missionScreen)

		this.lift = new BridgeLift(this.toonMap)
		const tower = buildCommandTower(this.toonMap, this.instruments, this.crew, this.lift)
		tower.position.set(0, -0.52, -8.65)
		this.scene.add(tower)

		// Yaw aims the front (+Z) at the chart table. Pitch sets each display's rake.
		const chartTable = tower.localToWorld(new THREE.Vector3(0, 6.48, 0.23))
		const faceBridge = (screen: THREE.Object3D, pitch: number) => {
			const yaw = Math.atan2(chartTable.x - screen.position.x, chartTable.z - screen.position.z)
			screen.rotation.set(THREE.MathUtils.degToRad(pitch), yaw, 0, "YXZ")
		}

		// The front display turns into the far gallery at the corner of the pit.
		faceBridge(missionScreen, -3)
		const diamondWall = new THREE.Mesh(
			new THREE.PlaneGeometry(14.8, 6.1),
			new THREE.MeshBasicMaterial({
				map: makeDiamondWallTexture(),
				opacity: 0.92,
				fog: false,
				transparent: true,
				depthWrite: false,
			}),
		)
		diamondWall.position.set(chartTable.x, 6.1, 10.95)
		faceBridge(diamondWall, -8)
		this.scene.add(diamondWall)

		// ── Iconic Slanted Amber Holographic Coordinate Matrix Hanging Over Center-Back Pit (Ref #1) ──
		const gridGeometry = new THREE.PlaneGeometry(6.3, 8.4)
		const holoGrid = new THREE.Mesh(
			gridGeometry,
			new THREE.MeshBasicMaterial({
				map: makeHoloGridTexture(8, 10),
				color: 0xffca71,
				transparent: true,
				opacity: 0.90,
				fog: false,
				side: THREE.DoubleSide,
				depthWrite: false,
			}),
		)
		holoGrid.position.set(chartTable.x, 5.22, 3.48)
		faceBridge(holoGrid, -25)
		this.scene.add(holoGrid)

		this.scene.add(buildViceConsoleBay(-6.48, 8.6, this.instruments, this.toonMap, this.crew, chartTable))
		this.scene.add(buildViceConsoleBay(6.48, 8.6, this.instruments, this.toonMap, this.crew, chartTable))

		// ── Floating `EMERGENCY` Hexagonal Alert Plaques (ONLY shown on real Error!) ──
		const emergencyTex = makeEmergencyHexTexture()
		for (const [ex, ey, ez] of [[-6.8, 4.2, 11.8], [-5.6, 6.5, 11.8], [5.6, 6.5, 11.8], [6.8, 4.2, 11.8]] as const) {
			const emMat = new THREE.MeshBasicMaterial({ map: emergencyTex, transparent: true, opacity: 0, depthWrite: false })
			this.emergencyHexMats.push(emMat)
			const em = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), emMat)
			em.position.set(ex, ey, ez)
			faceBridge(em, -12)
			this.scene.add(em)
		}

		// ── Calibrated Central Tactile Projections (Orange-Red Contour Heat Slice + Emerald Vector Terrain) ──
		const heatGeo = new THREE.PlaneGeometry(8.3, 7.8, 80, 64)
		const hPos = heatGeo.attributes.position
		for (let i = 0; i < hPos.count; i++) {
			const hx = hPos.getX(i)
			const hy = hPos.getY(i)
			hPos.setZ(i, Math.cos(hx * 0.85 + Math.sin(hy * 1.5)) * Math.sin(hy * 1.35) * 0.24
				+ Math.sin(hx * 2.9 - hy * 2.1) * 0.08 + Math.cos(hx * 6.2 + hy * 3.6) * 0.035)
		}
		heatGeo.computeVertexNormals()
		const heatSlab = new THREE.Mesh(heatGeo, makeHeatTerrainMaterial())
		heatGeo.scale(1.22, 1, 1)
		heatSlab.position.set(chartTable.x, 2.68, 5.95)
		faceBridge(heatSlab, -74)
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
		const terrainMesh = new THREE.LineSegments(terrainGeo,
			new THREE.LineBasicMaterial({ color: 0x71ee96, transparent: true, opacity: 0.64 }))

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
		// Capture only architectural masses and fixed projection layers. The pane coating,
		// personnel and live instruments stay out of the single, softly filtered reflection.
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
		this.refreshGlazing()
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
			this.tour.interrupt()
			this.lift.activate()
		}
	}

	private applyTrace(snap: TraceSnapshot): void {
		this.displays.update(snap)
		const latest = snap.events.at(-1)
		this.livePhase = latest ? toLoopPhase(latest) : "idle"
		const states = getMagiStates(snap)
		for (const role of MAGI_ROLES) this.instruments[role].setState(states[role])
		this.fault = Boolean(latest?.isError || latest?.status === "error" || snap.gate.sandbox === "error" || snap.gate.model.phase === "error")
		for (const panel of this.emergencyHexMats) panel.opacity = this.fault ? 0.85 : 0
		this.callbacks.onTraceUpdate?.(snap)
	}

	public start(): void {
		if (this.running) return
		this.running = true
		this.tour.interrupt()
		this.lastTick = performance.now()
		this.tick(this.lastTick)
	}

	private tick = (now: number): void => {
		if (!this.running) return
		this.rafId = requestAnimationFrame(this.tick)
		const elapsed = Math.max(0, (now - this.lastTick) * 0.001)
		const dt = Math.min(elapsed, 0.1)
		this.lastTick = now

		if (this.simulator.consumeDirty() || !this.lastSnap) {
			this.lastSnap = this.simulator.getSnapshot()
			this.applyTrace(this.lastSnap)
		}
		const snap = this.lastSnap

		this.tour.update(now, elapsed)
		this.controls.update()
		this.lift.update(elapsed, this.reducedMotion.matches)
		const moving = (snap.running || snap.replaying) && !snap.pausedNextLabel
		this.crew.update(this.reducedMotion.matches ? 0 : dt, moving ? this.livePhase : "idle", this.fault)
		this.lighting.updateCutaway(this.camera.position.x, this.camera.position.z)
		MAGI_ROLES.forEach((role, i) => this.instruments[role].setTime(now / 1000 + i * 0.73, !this.reducedMotion.matches))
		this.renderer.render(this.scene, this.camera)
	}

	public showView(id: string): boolean {
		const view = getCommandView(id)
		if (view.id !== id) return false
		this.view = view
		this.tour.interrupt()
		// Clear residual orbit damping before applying the calibrated camera.
		this.controls.enableDamping = false
		this.controls.update()
		this.controls.enableDamping = true
		this.camera.position.set(...view.eye)
		this.controls.target.set(...view.target)
		const distance = this.camera.position.distanceTo(this.controls.target)
		this.controls.minDistance = Math.min(6, distance)
		this.controls.maxDistance = Math.max(30, distance)
		this.camera.fov = view.fov
		this.handleResize()
		this.controls.update()
		return true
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
		this.tour.dispose()
		if (this.rafId !== null) cancelAnimationFrame(this.rafId)
		this.resizeObserver?.disconnect()
		window.removeEventListener("resize", this.handleResize)
		this.renderer.domElement.removeEventListener("pointerdown", this.handlePress)
		this.renderer.domElement.removeEventListener("pointerup", this.handleRelease)
		this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLoss)
		this.renderer.domElement.removeEventListener("webglcontextrestored", this.refreshGlazing)
		this.controls.dispose()
		this.crew.dispose()
		this.lift.dispose()
		for (const role of MAGI_ROLES) this.instruments[role].dispose()
		this.displays.dispose()
		this.glazingTarget.dispose()
		this.toonMap.dispose()
		this.renderer.dispose()
		if (this.renderer.domElement.parentNode === this.container) {
			this.container.removeChild(this.renderer.domElement)
		}
	}
}
