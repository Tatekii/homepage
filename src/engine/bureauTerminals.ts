import * as THREE from "three"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import { MODEL_NAME, MODEL_DTYPE } from "../config/localModel"
import type { TerminalScreen } from "../ui/terminal"
import { modelMeterFraction } from "../sandbox/LocalModelClient"
import { buildDesk, scales } from "./bureauDesk"

// Needle travel matches the printed scale on each receiver. Missing timing
// data places the needle at rest and leaves the digital value blank.
export function deskReadings({ events, gate, contextCount }: TraceSnapshot) {
	let timing: number | undefined
	for (const event of events) if (event.latencyMs != null) timing = event.latencyMs
	const model = gate.model
	const progress = modelMeterFraction(model) ?? (model.phase === "ready" ? 1 : (model.progress ?? 0) / 100)
	const values = [contextCount, timing, events.length, Math.round(progress * 100)]
	return values.map((value, i) => ({
		value: value == null ? "--" : String(+value.toFixed(1)),
		ratio: Math.min(1, Math.max(0, (value ?? 0) / scales[i].end)),
	}))
}

function station(index: number) {
	const face = document.createElement("canvas")
	face.width = 640
	face.height = 480
	const ctx = face.getContext("2d")!
	const texture = new THREE.CanvasTexture(face)
	texture.colorSpace = THREE.SRGBColorSpace
	const { desk, bulb, needle } = buildDesk(texture, index)
	desk.name = ["dispatch", "switchboard", "records", "relay"][index]
	const glass = desk.children[0]
	glass.name = ["session", "teletype", "routing", "circuits"][index]
	const header = ["CORRESPONDENCE", "LINE MONITOR", "ROUTING SLIP", "EQUIPMENT"][index]
	const green = index === 2 ? "#ffd28a" : "#8cf998"
	function print(rows: string[], status: string, fault: boolean, meter: ReturnType<typeof deskReadings>[number]) {
		needle.position.x = .168 + meter.ratio * .404
		ctx.fillStyle = index === 2 ? "#241605" : "#061d12"
		ctx.fillRect(0, 0, 640, 480)
		ctx.fillStyle = fault ? "#ff7e50" : green
		ctx.font = "bold 25px monospace"
		ctx.fillRect(23, 26, 594, 39)
		ctx.fillStyle = "#081c11"
		ctx.fillText("FBC   /   " + header + "   " + (index + 1).toString().padStart(2, "0"), 34, 54)
		ctx.fillStyle = green
		ctx.font = "bold 22px monospace"
		// Keep the end of a long command and its cursor visible on a 42-column CRT.
		const lines = rows.slice(-10).flatMap(row => row.match(/.{1,42}(?:\s|$)|.{1,42}/gu) ?? [""])
		lines.slice(-9).forEach((row, j) => ctx.fillText(row, 32, 103 + j * 30, 572))
		ctx.fillRect(26, 364, 588, 2)
		ctx.font = "bold 21px monospace"
		ctx.fillText(scales[index].name + "   " + meter.value, 30, 401, 234)
		for (let k = 0; k < 32; k++) {
			const on = k < Math.round(32 * meter.ratio)
			ctx.fillRect(281 + k * 10, on ? 382 : 397, 7, on ? 20 : 5)
		}
		ctx.fillText(status, 30, 445, 574)
		texture.needsUpdate = true
	}
	return { desk, bulb, glass, print, texture }
}

export class BureauTerminals {
	readonly desks = [0, 1, 2, 3].map(station)
	private lastFrame?: TerminalScreen
	private lastTrace?: TraceSnapshot
	readonly screens

	constructor() {
		const [grid, diamond, heat, traffic] = this.desks.map(d => d.glass)
		this.screens = { grid, diamond, heat, traffic }
	}

	updateTerminal(frame: TerminalScreen, snap: TraceSnapshot) {
		if (frame === this.lastFrame && snap === this.lastTrace) return
		this.lastFrame = frame
		this.lastTrace = snap
		const { model, sandbox, sandboxProbe } = snap.gate
		const readings = deskReadings(snap)
		const load = [MODEL_NAME + " / " + MODEL_DTYPE.toUpperCase(), model.detail, frame.startup || model.phase.toUpperCase()]
		const device = [MODEL_NAME + "  " + (model.backend ?? model.phase).toUpperCase(),
			model.work ? "EVALUATING   " + model.work.generated + " / " + model.work.limit : model.detail,
			"ISOLATION    " + sandbox.toUpperCase(), "MESSAGES     " + snap.contextCount,
			...snap.events.slice(-5).map(e => e.phase.toUpperCase().padEnd(10) + e.title)]
		const log = frame.entries.flatMap(e => e.text.split("\n").filter(Boolean))
		const status = frame.status + (frame.percent == null ? "" : "  " + frame.percent + "%")
		const traffic = snap.events.map(e => e.moduleId.toUpperCase().padEnd(10) + e.title + (e.latencyMs == null ? "" : " " + e.latencyMs.toFixed(1) + "ms"))
		const probe = sandboxProbe ? ["FRAME   " + sandboxProbe.iframeMs.toFixed(1) + " ms",
			"WORKER  " + sandboxProbe.workerMs.toFixed(1) + " ms"] : []
		const page = log.length ? log : [...load, "", "SANDBOX     " + sandbox.toUpperCase(), ...probe]
		const feed = [page, [...page.slice(-7), "", "> " + frame.draft + "_"], traffic.length ? traffic : [...load, ...probe], device]
		const fault = model.phase === "error" || sandbox === "error" || !!snap.events.at(-1)?.isError
		this.desks.forEach((d, i) => d.print(frame.startup ? load : feed[i], status, fault, readings[i]))
	}

	updateLamps(busy: boolean, fault: boolean, t: number) {
		for (const [i, d] of this.desks.entries())
			d.bulb.color.setHex(fault ? 0xff3612 : busy ? Math.sin(t * 12 + i) > 0 ? 0xffca5a : 0x7f3215 : 0x8bc979)
	}

	dispose() {
		for (const desk of this.desks) desk.texture.dispose()
	}
}
