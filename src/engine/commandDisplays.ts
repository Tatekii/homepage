import * as THREE from "three"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import { getMagiStates, MAGI_ROLES, MAGI_STATES, type MagiRole } from "./magiIndicators"

function screen(width: number, height: number) {
	const canvas = document.createElement("canvas")
	canvas.width = width
	canvas.height = height
	const texture = new THREE.CanvasTexture(canvas)
	texture.colorSpace = THREE.SRGBColorSpace
	return texture
}

function drawSurvey(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent: string) {
	ctx.save()
	ctx.translate(x, y)
	ctx.beginPath()
	ctx.rect(0, 0, w, h)
	ctx.clip()
	for (let row = 0; row < 29; row++) {
		const z = row / 28
		ctx.strokeStyle = row % 5 === 0 ? accent : "#98562e"
		ctx.lineWidth = row % 5 === 0 ? 1.7 : 1
		ctx.beginPath()
		for (let col = 0; col <= 105; col++) {
			const u = col / 105
			const ridge = 0.50 + 0.26 * Math.sin(u * 14 + z * 4) + 0.14 * Math.sin(u * 30 - z * 5) + 0.08 * Math.sin(u * 58 + z * 3)
			const depth = (1 - Math.abs(2 * z - 1) ** 1.8) * Math.sin(u * Math.PI)
			const py = h * (0.16 + z * 0.82 - ridge * depth * 0.55)
			if (col === 0) ctx.moveTo(0, py)
			else ctx.lineTo(u * w, py)
		}
		ctx.stroke()
	}
	ctx.restore()
}

// The room instruments show signals. The terminal owns the conversation.
export class CommandDisplays {
	readonly main = screen(1280, 520)
	readonly stations = { model: screen(576, 232), context: screen(576, 232), tools: screen(576, 232) }
	private surveyColor = ""

	update(snap: TraceSnapshot): void {
		const states = getMagiStates(snap)
		const signal = MAGI_ROLES.map(role => states[role])
		const accent = signal.includes("fault") ? "#ff6756" : snap.running ? "#74dde2" : snap.completed ? "#94d6ab" : "#ffbc65"
		if (accent !== this.surveyColor) {
			this.surveyColor = accent
			const ctx = this.main.image.getContext("2d")!
			ctx.fillStyle = "#100e17"
			ctx.fillRect(0, 0, 1280, 520)
			drawSurvey(ctx, 0, 0, 1280, 520, accent)
			this.main.needsUpdate = true
		}
		for (const role of MAGI_ROLES) {
			const state = states[role]
			const color = "#" + MAGI_STATES[state].color.toString(16).padStart(6, "0")
			this.drawStation(role, color, snap)
		}
	}

	private drawStation(role: MagiRole, color: string, snap: TraceSnapshot) {
		const texture = this.stations[role]
		const ctx = texture.image.getContext("2d")!
		ctx.fillStyle = "#101820"
		ctx.fillRect(0, 0, 576, 232)
		ctx.strokeStyle = "#283943"
		ctx.lineWidth = 1
		ctx.beginPath()
		for (let x = 20; x < 576; x += 24) { ctx.moveTo(x, 16); ctx.lineTo(x, 214) }
		for (let y = 20; y < 232; y += 24) { ctx.moveTo(16, y); ctx.lineTo(555, y) }
		ctx.stroke()

		const { model, sandbox } = snap.gate
		const events = snap.events.slice(-18)
		const count = role === "model" ? model.progress / 100 : role === "context" ? snap.contextCount / 16
			: sandbox === "ready" ? 1 : 0
		// A phase stamp for each transaction on this machine's bus.
		const relevant = (id: string) => role === "model" ? id === "soc-core" : role === "context" ? id === "context"
			: id === "sandbox" || id === "worker" || id === "vfs"
		ctx.strokeStyle = color
		ctx.lineWidth = 4
		ctx.beginPath()
		ctx.moveTo(206, 135)
		for (const [i, ev] of events.entries()) {
			const x = 210 + i * 18
			const active = relevant(ev.fromModule) || relevant(ev.toModule)
			const rise = active ? (ev.isError ? -30 : ev.phase === "observe" ? 32 : 64) : 0
			ctx.lineTo(x, 135)
			ctx.lineTo(x + 5, 135 - rise)
			ctx.lineTo(x + 10, 135)
		}
		ctx.lineTo(550, 135)
		ctx.stroke()

		for (let i = 0; i < 18; i++) {
			ctx.fillStyle = i < Math.ceil(Math.min(1, count) * 18) ? color : "#30434c"
			ctx.fillRect(209 + i * 19, 175, 13, 12)
		}

		ctx.save()
		ctx.translate(100, 111)
		ctx.strokeStyle = color
		ctx.lineWidth = 4
		if (role === "model") {
			for (const r of [39, 66]) {
				ctx.beginPath()
				ctx.arc(0, 0, r, Math.PI * 0.72, Math.PI * 2.28)
				ctx.stroke()
			}
			const a = Math.PI * (0.72 + 1.56 * count)
			ctx.beginPath()
			ctx.moveTo(0, 0)
			ctx.lineTo(Math.cos(a) * 61, Math.sin(a) * 61)
			ctx.stroke()
		} else if (role === "context") {
			for (let i = 0; i < 5; i++) {
				ctx.strokeRect(-51, -55 + i * 24, 102, 15)
				ctx.fillStyle = color
				ctx.fillRect(-49, -53 + i * 24, Math.min(98, Math.max(0, snap.contextCount - 3 * i) * 32), 11)
			}
		} else {
			for (const x of [-39, 39]) {
				ctx.strokeRect(x - 20, -28, 40, 56)
				for (const y of [-12, 0, 12]) {
					ctx.fillStyle = color
					ctx.fillRect(x - 10, y, 20, 3)
				}
			}
			ctx.beginPath()
			ctx.moveTo(-18, 0)
			ctx.lineTo(18, 0)
			ctx.stroke()
		}
		ctx.restore()
		texture.needsUpdate = true
	}

	dispose() {
		this.main.dispose()
		for (const texture of Object.values(this.stations)) texture.dispose()
	}
}
