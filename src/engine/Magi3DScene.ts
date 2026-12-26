import * as THREE from "three"
import { CameraControls } from "./CameraControls"
import type { AgentSimulator, TraceSnapshot } from "../agent/AgentSimulator"
import { toLoopPhase, type LoopPhase } from "../thread/ThreadGraph"
import { CREW_GROUPS, CREW_TASKS, LIGHTING_MODES, PROJECTION_LAYERS, SCENES,
	type CommandStage, type SceneLocation, type SceneAction, type SceneResult, type SceneSnapshot, type StageCallbacks } from "./CommandStage"
import { SCENE_TITLES, VIEW_IDS, getCommandView, type CommandView } from "./commandViews"
import { COL_BG, makeToonGradient } from "./nervBuilders"
import { CommandDisplays } from "./commandDisplays"
import { SceneGraph } from "./SceneGraph"
import { NervRoom } from "./nervRoom"
import { WunderRoom } from "./wunderRoom"
import { ResonantStreet } from "./resonantStreet"
import { fieldTeamNames } from "./resonantCrew"
import { BureauRoom } from "./bureauRoom"

interface Session {
	location: SceneLocation
	room: NervRoom | WunderRoom | ResonantStreet | BureauRoom
	camera: THREE.PerspectiveCamera
	controls: CameraControls
	home: CommandView
	view: CommandView
	graph: SceneGraph
}

/** The rooms share one renderer, one animation loop and one set of live textures.
 * A room keeps its camera, crew assignments and undo history while off screen. */
export class Magi3DScene implements CommandStage {
	private readonly renderer: THREE.WebGLRenderer
	private readonly sessions = new Map<SceneLocation, Session>()
	private active: Session
	private readonly displays = new CommandDisplays()
	private readonly toonMap = makeToonGradient()
	private get camera() { return this.active.camera }
	private get controls() { return this.active.controls }
	private get room() { return this.active.room }
	private readonly resizeObserver: ResizeObserver | null = null
	private rafId: number | null = null
	private running = false
	private lastTick = 0
	private cw = 912
	private ch = 800
	private lastSnap: TraceSnapshot | null = null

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

		this.cw = Math.max(container.clientWidth, 1)
		this.ch = Math.max(container.clientHeight, 1)
		this.active = this.session(SCENES.find(name => name === container.dataset.scene) ?? "nerv", container.dataset.view)
		this.container.appendChild(this.renderer.domElement)
		this.controls.connect(this.renderer.domElement)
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

	private session(location: SceneLocation, requested?: string): Session {
		const existing = this.sessions.get(location)
		if (existing) return existing
		const portrait = this.cw < 660 && this.ch > this.cw
		const home = getCommandView(requested ?? (portrait && location === "nerv" ? "tower" : null), location, portrait)
		const camera = new THREE.PerspectiveCamera(home.fov, this.cw / this.ch, 0.04, location === "resonant" ? 500 : 120)
		const controls = new CameraControls(camera)
		controls.setView(home)
		controls.addEventListener("start", () => { this.renderer.domElement.style.cursor = "grabbing" })
		controls.addEventListener("end", () => { this.renderer.domElement.style.cursor = "grab" })
		const room = location === "control" ? new BureauRoom()
			: location === "resonant" ? new ResonantStreet()
			: location === "wunder" ? new WunderRoom(this.displays, this.toonMap)
			: new NervRoom(this.renderer, camera, this.displays, this.toonMap)
		const graph = new SceneGraph(room.scene, camera, controls, this.toonMap)
		const session = { room, location, graph, camera, controls, home, view: home }
		this.sessions.set(location, session)
		return session
	}

	private switchTo(location: SceneLocation, view?: string) {
		if (location === this.active.location) return
		const next = this.session(location)
		this.controls.disconnect()
		this.active = next
		this.controls.connect(this.renderer.domElement)
		this.renderer.domElement.style.cursor = "grab"
		if (view) this.applyView(getCommandView(view, location, this.cw < 660 && this.ch > this.cw))
		this.handleResize()
		this.renderer.shadowMap.needsUpdate = true
		this.lastSnap = null
		// Submit the new room's first frame before the terminal confirms the switch.
		this.draw(performance.now())
	}

	private refreshGlazing = () => {
		if (this.room instanceof NervRoom) this.room.refreshGlazing()
	}

	private handleContextLoss = (event: Event): void => {
		event.preventDefault()
		this.callbacks.onContextLost?.()
	}

	private handleResize = (): void => {
		this.cw = Math.max(this.container.clientWidth || 912, 1)
		this.ch = Math.max(this.container.clientHeight || 800, 1)
		// Reframe the default deck when rotating a phone. Preserve a visitor's manual orbit.
		if (this.atPreset()) {
			const deck = getCommandView(this.active.view.id, this.active.location, this.cw < 660 && this.ch > this.cw)
			if (deck !== this.active.view) this.applyView(deck)
		}
		this.controls.resize(this.cw / this.ch)
		this.renderer.setSize(this.cw, this.ch, false)
	}

	private handlePress = (event: PointerEvent): void => {
		this.press.set(event.clientX, event.clientY)
	}

	private handleRelease = (event: PointerEvent): void => {
		const lift = this.room.lift
		const bureau = this.room instanceof BureauRoom ? this.room : null
		if ((!lift && !bureau) || event.button !== 0 || Math.hypot(event.clientX - this.press.x, event.clientY - this.press.y) > 5) return
		const rect = this.renderer.domElement.getBoundingClientRect()
		const pointer = new THREE.Vector2(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height)
		this.picker.setFromCamera(pointer, this.camera)
		if (bureau) {
			const hit = this.picker.intersectObjects(bureau.scene.children, true).find(h =>
				h.object instanceof THREE.Mesh && h.object.material.depthWrite)
			if (hit && bureau.phone.getObjectById(hit.object.id)) {
				this.showView(this.active.view.id === "hotline" ? "communications" : "hotline")
				if (this.lastSnap) this.callbacks.onTraceUpdate?.(this.lastSnap)
			}
			return
		}
		if (!lift) return
		const call = this.picker.intersectObject(lift.callTarget, false)[0]
		if (!call) return
		// Only test occlusion when the pointer hits the lift call panel.
		const solids: THREE.Mesh[] = []
		this.room.scene.traverseVisible(part => {
			if (!(part instanceof THREE.Mesh) || part === lift.callTarget) return
			const materials = Array.isArray(part.material) ? part.material : [part.material]
			if (materials.some(m => m.visible && m.depthWrite && !m.transparent)) solids.push(part)
		})
		const nearest = this.picker.intersectObjects(solids, false)[0]
		if (!nearest || call.distance <= nearest.distance + 0.025) {
			lift.activate()
		}
	}

	private applyTrace(snap: TraceSnapshot): void {
		if (!("film" in this.room)) this.displays.update(snap)
		this.room.updateTrace(snap)
		const latest = snap.events.at(-1)
		this.livePhase = latest ? toLoopPhase(latest) : "idle"
		this.fault = Boolean(latest?.isError || latest?.status === "error" || snap.gate.sandbox === "error" || snap.gate.model.phase === "error")
		this.callbacks.onTraceUpdate?.(snap)
	}

	public start(): void {
		if (this.running) return
		this.running = true
		this.lastTick = performance.now()
		this.tick()
	}

	private tick = (): void => {
		if (!this.running) return
		this.rafId = requestAnimationFrame(this.tick)
		this.draw(performance.now())
	}

	private draw(now: number): void {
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
		if (frame && "terminals" in this.room) this.room.terminals.updateTerminal(frame, snap)
		else if (frame) this.displays.updateTerminal(frame, snap.gate)
		// The reflection samples the newly painted glass only when the runtime settles.
		if (snap !== previous && (!previous || (!snap.running && !snap.replaying && (previous.events.at(-1) !== snap.events.at(-1) ||
			previous.gate.sandbox !== snap.gate.sandbox || previous.gate.model.phase !== snap.gate.model.phase)))) this.refreshGlazing()

		this.controls.update()
		const previousLiftState = this.room.lift?.state ?? null
		this.room.lift?.update(elapsed, this.reducedMotion.matches)
		if (previousLiftState !== (this.room.lift?.state ?? null) && this.lastSnap) this.callbacks.onTraceUpdate?.(this.lastSnap)
		const moving = (snap.running || snap.replaying) && !snap.pausedNextLabel
		this.room.crew?.update(this.reducedMotion.matches ? 0 : dt, moving ? this.livePhase : "idle", this.fault)
		if (this.room instanceof NervRoom) this.room.updateView(this.camera)
		this.room.updateTime(now / 1000, !this.reducedMotion.matches, dt)
		if ("film" in this.room) {
			this.room.film.render(this.renderer, this.room.scene, this.camera, this.active.view.id === "hotline" && this.atPreset())
		} else this.renderer.render(this.room.scene, this.camera)
	}

	public showView(id: string): boolean {
		if (this.active.location === "control") {
			if (id === "layout" || id === "tower") id = "gallery"
			if (id === "consoles" || id === "stations") id = "switchboard"
			if (id === "hall") id = "communications"
			if (id === "crew") id = "threshold"
		}
		if (this.active.location === "nerv" && id === "stations") id = "consoles"
		if (this.active.location === "wunder") {
			if (id === "layout") id = "assembly"
			if (id === "consoles") id = "stations"
			if (id === "hall" || id === "bridge-axis") id = "bridge-deck"
		}
		if (this.active.location === "resonant") {
			if (id === "layout" || id === "tower") id = "gallery"
			if (id === "consoles" || id === "stations") id = "relay"
			if (id === "hall") id = "manhattan"
			if (id === "crew") id = "checkpoint"
		}
		const location = this.active.location
		if (!VIEW_IDS[location].includes(id)) {
			const owners = SCENES.filter(scene => VIEW_IDS[scene].includes(id))
			if (owners.length !== 1) return false
			this.switchTo(owners[0], id)
			return true
		}
		const view = getCommandView(id, this.active.location, this.cw < 660 && this.ch > this.cw)
		this.applyView(view)
		this.handleResize()
		return true
	}

	private applyView(view: CommandView) {
		this.active.view = view
		this.controls.setView(view)
	}

	private atPreset() {
		const { view } = this.active
		return Math.abs(this.camera.fov - view.fov) < 0.001 && view.eye.every((v, i) =>
			Math.abs(v - this.camera.position.getComponent(i)) < 0.001 &&
			Math.abs(view.target[i] - this.controls.target.getComponent(i)) < 0.001)
	}

	public getSceneSnapshot(): SceneSnapshot {
		const eye = this.camera.position.toArray(), target = this.controls.target.toArray()
		const visible = PROJECTION_LAYERS.filter(key => key !== "all" && this.room.holograms[key].visible)
		return { location: this.active.location, renderer: "3d", nodes: this.active.graph.snapshot(), view: this.atPreset() ? this.active.view.id : "orbit", camera: { eye, target }, lift: this.room.lift?.state ?? null, cabin: this.room.lift?.cabin ?? null,
			projection: visible.length === PROJECTION_LAYERS.length - 1 ? "all" : visible.join(", ") || "none",
			lighting: this.room.lighting.mode, crew: this.room.crew?.read() ?? [] }
	}

	public executeScene(action: SceneAction): SceneResult {
		let ok = true, text = ""
		const team = (group: typeof CREW_GROUPS[number] | "all") =>
			this.room instanceof ResonantStreet ? fieldTeamNames[group] : group
		switch (action.type) {
			case "switch":
				if (!SCENES.includes(action.location)) {
					ok = false
					text = "Unknown scene."
					break
				}
				this.switchTo(action.location)
				text = SCENE_TITLES[action.location]
				break
			case "edit":
				try {
					text = this.active.graph.apply(action.edit)
					if (action.edit.op !== "list" && action.edit.op !== "read") {
						this.renderer.shadowMap.needsUpdate = true
						if (this.room instanceof NervRoom) this.room.updateView(this.camera)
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
					const views = VIEW_IDS[this.active.location]
					ok = this.showView(views[(views.indexOf(this.active.view.id) + 1) % views.length])
				}
				else ok = this.showView(action.id)
				text = ok ? "Camera · " + this.active.view.id
					: "Use /view to list available cameras."
				break
			case "orbit": {
				const angle = action.degrees % 360
				if (!Number.isFinite(angle)) {
					ok = false
					text = "Enter a finite rotation angle in degrees."
					break
				}
				const turned = this.controls.orbitBy(angle)
				text = Math.abs(turned) < 0.01 ? "Camera · orientation unchanged"
					: "Camera · orbit " + Number(Math.abs(turned).toFixed(2)) + "° " + (turned > 0 ? "right" : "left")
				if (Math.abs(turned - angle) > 0.01) text += " · orbit limit"
				break
			}
			case "zoom": {
				if (!Number.isFinite(action.factor) || action.factor <= 0) {
					ok = false
					text = "Zoom needs a positive scale factor."
					break
				}
				const before = this.camera.getFocalLength()
				this.controls.dollyIn(1 / action.factor)
				const zoom = this.camera.getFocalLength() / before
				text = "Camera · zoom " + zoom.toFixed(2) + "× · FOV " + this.camera.fov.toFixed(2) + "°"
				if (zoom < action.factor - 0.001) text += " · near limit"
				if (zoom > action.factor + 0.001) text += " · far limit"
				break
			}
			case "lift": {
				if (!this.room.lift) { ok = false; text = "The bridge lift is in NERV. Use /scene nerv."; break }
				const started = this.room.lift.activate()
				text = started ? "Bridge lift · up." : "Bridge lift already in service · " + this.room.lift.state + "."
				break
			}
			case "crew":
				if (!this.room.crew) { ok = false; text = "No operators are on duty in Communications."; break }
				ok = (action.group === "all" || CREW_GROUPS.includes(action.group)) && CREW_TASKS.includes(action.task)
				if (ok) this.room.crew.assign(action.group, action.task, this.lastSnap?.running ? this.livePhase : "idle", this.fault, this.reducedMotion.matches)
				text = ok ? "Crew assignment · " + team(action.group) + " · " + action.task : "Unknown crew group or assignment."
				break
			case "projection":
				ok = PROJECTION_LAYERS.includes(action.layer)
				if (ok) {
					for (const [name, panel] of Object.entries(this.room.holograms)) panel.visible = action.layer === "all" || name === action.layer
					this.refreshGlazing()
				}
				text = ok ? "Projection · " + action.layer : "Unknown projection layer."
				break
			case "lighting":
				ok = LIGHTING_MODES.includes(action.mode)
				if (ok) { this.room.lighting.setMode(action.mode); this.refreshGlazing() }
				text = ok ? "Room lighting · " + action.mode : "Unknown lighting mode."
				break
			default: ok = false; text = "Unknown scene action."
		}
		const scene = this.getSceneSnapshot()
		if (action.type === "inspect") {
			if (action.path) scene.nodes?.push(this.active.graph.resolve(action.path))
			text = scene.location.toUpperCase() + " · 3D · view " + scene.view + (scene.lift ? " · lift " + scene.lift : "") + " · projection " + scene.projection + " · lighting " + scene.lighting
			text += " · key " + this.active.graph.resolve("key-light").fields.intensity + " · fog " + this.active.graph.resolve("room").fields.density
			if (scene.view === "orbit" && scene.camera) text += " · eye " + scene.camera.eye.map(v => v.toFixed(2)).join(", ")
		}
		if (action.type === "inspect" || (ok && action.type === "crew")) {
			for (const crew of scene.crew) {
				if (action.type === "crew" && action.group !== "all" && action.group !== crew.group) continue
				const poses = [crew.working && crew.working + " operating", crew.reporting && crew.reporting + " reporting",
					crew.observing && crew.observing + " observing", crew.walking && crew.walking + " walking"].filter(Boolean).join(", ")
				text += "\n" + team(crew.group) + " ×" + crew.count + " · " + crew.task + " · " + poses
			}
		}
		return { ok, text, scene }
	}

	public callLift(): boolean {
		if (!this.room.lift) return false
		this.showView("lift")
		this.room.lift.activate()
		return true
	}

	public resetCamera(): void {
		this.showView(this.active.home.id)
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
		for (const { graph, room, controls } of this.sessions.values()) {
			controls.dispose()
			graph.dispose()
			room.dispose()
			// Static hulls and the panorama own GPU resources outside the instruments.
			const resources = new Set<THREE.BufferGeometry | THREE.Material>()
			room.scene.traverse(node => {
				if (node instanceof THREE.DirectionalLight) node.shadow.dispose()
				if (node instanceof THREE.InstancedMesh) node.dispose()
				if (node instanceof THREE.Sprite) resources.add(node.material)
				if (!(node instanceof THREE.Mesh || node instanceof THREE.Line)) return
				resources.add(node.geometry)
				for (const m of Array.isArray(node.material) ? node.material : [node.material]) resources.add(m)
			})
			for (const resource of resources) resource.dispose()
		}
		this.displays.dispose()
		this.toonMap.dispose()
		this.renderer.dispose()
		if (this.renderer.domElement.parentNode === this.container) {
			this.container.removeChild(this.renderer.domElement)
		}
	}
}
