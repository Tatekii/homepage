import type { AgentSimulator, TraceSnapshot } from "../agent/AgentSimulator"
import type { CommandStage, StageCallbacks } from "./CommandStage"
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
	private lastSnap: TraceSnapshot | null = null

	constructor(
		private readonly container: HTMLElement,
		private readonly simulator: AgentSimulator,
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
		const heightLimit = Math.max(1, roomHeight - gap - bezel) * 0.72
		const width = Math.min(cw * 0.86, heightLimit * aspect)
		const height = width / aspect
		const smallW = (width - 2 * gap) / 3
		const smallH = smallW * 232 / 576
		const x = (cw - width) / 2
		const y = top + Math.max(0, (roomHeight - height - (gap + smallH + bezel)) / 2)
		ctx.fillStyle = "#181923"
		ctx.fillRect(x - 3, y - 3, width + 6, height + 6)
		ctx.drawImage(sheet, x, y, width, height)
		const states = getMagiStates(snap)
		const panelY = y + height + gap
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
		const animating = this.instrumentsBusy && !this.reducedMotion.matches
		if (this.needsRender || (animating && now - this.lastDraw >= 100)) {
			this.draw(this.lastSnap, now)
			this.lastDraw = now
		}
		this.needsRender = false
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
