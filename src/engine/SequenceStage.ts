import type { AgentSimulator, TraceSnapshot } from "../agent/AgentSimulator"
import type { CommandStage, SceneAction, SceneResult, SceneSnapshot, StageCallbacks } from "./CommandStage"
import { CommandDisplays } from "./commandDisplays"
import { getMagiStates, MAGI_ROLES, MAGI_STATES, MAGI_UNITS, tubeBrightness } from "./magiIndicators"

/** Software projection of the same control room instruments used by the WebGL stage. */
export class SequenceStage implements CommandStage {
	private readonly canvas = document.createElement("canvas")
	private readonly ctx: CanvasRenderingContext2D
	private readonly displays = new CommandDisplays()
	private readonly resizeObserver: ResizeObserver | null
	private rafId: number | null = null
	private running = false
	private lastDraw = 0
	private readonly reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
	private instrumentsBusy = false
	private cw = 1
	private ch = 1
	private dpr = 1
	private needsRender = true
	private projection: "all" | "diamond" | "grid" = "all"
	private lastSnap: TraceSnapshot | null = null

	constructor(
		private readonly container: HTMLElement,
		private readonly simulator: Pick<AgentSimulator, "consumeDirty" | "getSnapshot">,
		private readonly callbacks: StageCallbacks = {},
	) {
		const ctx = this.canvas.getContext("2d")
		if (!ctx) throw new Error("Canvas2D unavailable")
		this.ctx = ctx
		this.canvas.style.cssText = "width:100%;height:100%;display:block"
		this.canvas.setAttribute("role", "img")
		this.canvas.setAttribute("aria-label", "MAGI control room instruments")
		this.container.appendChild(this.canvas)
		window.addEventListener("resize", this.handleResize, { passive: true })
		this.resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(this.handleResize)
		this.resizeObserver?.observe(container)
		this.handleResize()
	}

	private handleResize = () => {
		this.cw = Math.max(1, this.container.clientWidth)
		this.ch = Math.max(1, this.container.clientHeight)
		this.dpr = Math.min(window.devicePixelRatio || 1, 2)
		this.canvas.width = Math.round(this.cw * this.dpr)
		this.canvas.height = Math.round(this.ch * this.dpr)
		this.needsRender = true
	}

	private drawTerminalGlass(sheet: HTMLCanvasElement, x: number, y: number, width: number, height: number) {
		const { ctx, dpr } = this
		ctx.save()
		ctx.beginPath()
		ctx.roundRect(x, y, width, height, height * 0.025)
		ctx.clip()
		ctx.fillStyle = "#142027"
		ctx.fillRect(x, y, width, height)
		ctx.globalAlpha = 0.87
		ctx.drawImage(sheet, x, y, width, height)

		// A faint displaced copy spreads the brighter phosphor strokes into their neighbours.
		ctx.globalCompositeOperation = "screen"
		ctx.globalAlpha = 0.12
		const spread = Math.min(1.3 / dpr, width / sheet.width * 1.8)
		ctx.drawImage(sheet, x + spread, y, width, height)
		ctx.globalCompositeOperation = "source-over"
		ctx.globalAlpha = 1

		// Fade the raster before the lines fall below two physical pixels per period.
		const rows = 180, pitch = height / rows
		const contrast = 0.20 * Math.max(0, Math.min(1, pitch * dpr - 2))
		if (contrast > 0) {
			ctx.fillStyle = `rgba(3, 10, 17, ${contrast})`
			ctx.beginPath()
			for (let row = 0; row < rows; row++) ctx.rect(x, y + row * pitch, width, pitch * 0.32)
			ctx.fill()
		}
		ctx.translate(x + width / 2, y + height / 2)
		ctx.scale(width / 2, height / 2)
		const glass = ctx.createRadialGradient(-0.13, -0.22, 0.05, 0, 0, 1.42)
		glass.addColorStop(0, "rgba(155,196,208,0.055)")
		glass.addColorStop(0.48, "rgba(12,22,29,0)")
		glass.addColorStop(0.83, "rgba(8,17,23,0.15)")
		glass.addColorStop(1, "rgba(5,12,19,0.40)")
		ctx.fillStyle = glass
		ctx.fillRect(-1, -1, 2, 2)
		ctx.restore()
	}

	private draw(snap: TraceSnapshot, now: number) {
		const { ctx, cw, ch } = this
		ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
		const backdrop = ctx.createRadialGradient(cw / 2, ch * 0.43, 0, cw / 2, ch * 0.43, Math.max(cw, ch) * 0.7)
		backdrop.addColorStop(0, "#24202c")
		backdrop.addColorStop(1, "#080a11")
		ctx.fillStyle = backdrop
		ctx.fillRect(0, 0, cw, ch)
		const sheet = this.displays.main.image as HTMLCanvasElement
		const compact = cw < 660
		const top = Math.min(compact ? 70 : 90, ch * 0.14)
		const roomHeight = Math.max(1, ch - top - Math.min(compact ? 112 : 124, ch * 0.22))
		const gap = compact ? 5 : 14
		const aspect = sheet.width / sheet.height
		const bezel = compact ? 18 : 24
		const heightLimit = Math.max(1, roomHeight - 3 * gap - bezel) / (1.24 + aspect * 232 / (3 * 576))
		const width = Math.min(cw * 0.86, heightLimit * aspect)
		const height = width / aspect
		const smallW = (width - 2 * gap) / 3
		const smallH = smallW * 232 / 576
		const x = (cw - width) / 2
		const stripH = height * 0.24
		const y = top + Math.max(0, (roomHeight - height - stripH - smallH - bezel - 3 * gap) / 2)
		ctx.fillStyle = "#181923"
		ctx.fillRect(x - 3, y - 3, width + 6, height + 6)
		// Four upper window apertures sample the same rear display atlas as the GL wall.
		const windowW = width * 0.145, windowH = windowW * 0.36
		for (const [i, [sx, sy]] of [[215,26], [588,26], [90,150], [710,152]].entries()) {
			const wx = x + width * 0.5 + (i - 2) * (windowW + gap * 0.5)
			ctx.fillStyle = "#283440"
			ctx.fillRect(wx - 2, y - windowH - 11, windowW + 4, windowH + 4)
			ctx.drawImage(this.displays.rear.image, sx, sy, 208, 72, wx, y - windowH - 9, windowW, windowH)
		}
		this.drawTerminalGlass(sheet, x, y, width, height)
		const stripY = y + height + gap
		const instruments = [
			this.projection === "grid" ? null : this.displays.diamond.image,
			this.projection === "diamond" ? null : this.displays.grid.image,
			this.displays.chart.image,
		] as const
		for (const [i, surface] of instruments.entries()) {
			if (!surface) continue
			const scale = Math.min(smallW / surface.width, stripH / surface.height)
			const panelWidth = surface.width * scale, panelHeight = surface.height * scale
			ctx.drawImage(surface, x + i * (smallW + gap) + (smallW - panelWidth) / 2, stripY + (stripH - panelHeight) / 2, panelWidth, panelHeight)
		}
		ctx.drawImage(this.displays.ribbon.image, x, stripY + stripH, width, gap)
		const states = getMagiStates(snap)
		const panelY = stripY + stripH + gap * 2
		for (const [i, module] of MAGI_ROLES.entries()) {
			const panelX = x + i * (smallW + gap)
			const state = MAGI_STATES[states[module]]
			const clock = now / 1000 + i * 0.73
			const color = "#" + state.color.toString(16).padStart(6, "0")
			ctx.fillStyle = "#24212a"
			ctx.fillRect(panelX, panelY, smallW, smallH + bezel)
			ctx.drawImage(this.displays.stations[module].image, panelX, panelY, smallW, smallH)
			if (states[module] === "busy" && !this.reducedMotion.matches) {
				ctx.fillStyle = "rgba(125,202,161,0.12)"
				ctx.fillRect(panelX, panelY + (clock * 0.77 % 1) * (smallH - 3), smallW, 3)
			}
			ctx.font = (compact ? "10" : "12") + "px monospace"
			ctx.fillStyle = "#eaded5"
			ctx.fillText(MAGI_UNITS[module].number, panelX + 5, panelY + smallH + bezel * 0.72, smallW * 0.70)
			for (let tube = 0; tube < 6; tube++) {
				const lampX = panelX + smallW * (0.76 + (tube % 3) * 0.071)
				const lampY = panelY + smallH + bezel * 0.3 + Math.floor(tube / 3) * 4
				ctx.fillStyle = "#414950"
				ctx.fillRect(lampX, lampY, smallW * 0.055, 2)
				ctx.globalAlpha = tubeBrightness(states[module], tube, clock, !this.reducedMotion.matches)
				ctx.fillStyle = color
				ctx.fillRect(lampX, lampY, smallW * 0.055, 2)
				ctx.globalAlpha = 1
			}
		}
	}

	public start(): void {
		if (this.running) return
		this.running = true
		this.tick(performance.now())
	}

	private tick = (now: number) => {
		if (!this.running) return
		this.rafId = requestAnimationFrame(this.tick)
		const changed = this.simulator.consumeDirty()
		if (changed || !this.lastSnap) {
			this.lastSnap = this.simulator.getSnapshot()
			this.displays.update(this.lastSnap)
			this.instrumentsBusy = Object.values(getMagiStates(this.lastSnap)).includes("busy")
			this.callbacks.onTraceUpdate?.(this.lastSnap)
			this.needsRender = true
		}
		const frame = this.callbacks.readTerminal?.()
		if (frame && this.displays.updateTerminal(frame, this.lastSnap.gate)) this.needsRender = true
		const animating = this.instrumentsBusy && !this.reducedMotion.matches
		if (this.needsRender || (animating && now - this.lastDraw >= 100)) {
			this.draw(this.lastSnap, now)
			this.lastDraw = now
		}
		this.needsRender = false
	}

	public getSceneSnapshot(): SceneSnapshot {
		return { location: "nerv", renderer: "2d", view: "instruments", camera: null, lift: null, cabin: null, projection: this.projection, lighting: null, crew: [] }
	}

	public executeScene(action: SceneAction): SceneResult {
		if (action.type === "inspect") return { ok: true, text: "2D instrument panel · projection " + this.projection, scene: this.getSceneSnapshot() }
		if (action.type === "projection" && (action.layer === "all" || action.layer === "diamond" || action.layer === "grid")) {
			this.projection = action.layer
			this.needsRender = true
			return { ok: true, text: "2D projection · " + this.projection, scene: this.getSceneSnapshot() }
		}
		return { ok: false, text: "This action requires the 3D control room.", scene: this.getSceneSnapshot() }
	}

	public showView(_id: string): boolean {
		return false
	}

	public callLift(): boolean {
		return false
	}

	public resetCamera(): void {
		this.needsRender = true
	}

	public dispose(): void {
		this.running = false
		if (this.rafId !== null) cancelAnimationFrame(this.rafId)
		this.displays.dispose()
		this.resizeObserver?.disconnect()
		window.removeEventListener("resize", this.handleResize)
		if (this.canvas.parentNode === this.container) {
			this.container.removeChild(this.canvas)
		}
	}
}
