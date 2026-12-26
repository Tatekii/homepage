import * as THREE from "three"
import type { TerminalScreen } from "../ui/terminal"
import { drawTerminal } from "./terminalDisplay"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import { modelMeterFraction } from "../sandbox/LocalModelClient"
import { MODEL_DTYPE } from "../config/localModel"
import type { LoopEvent, ModuleSlotId } from "../thread/ThreadGraph"
import { getMagiStates, magiRoleFor, MAGI_ROLES, MAGI_STATES, MAGI_UNITS, type MagiRole } from "./magiIndicators"

type Ink = CanvasRenderingContext2D
const ink = { amber: "#ffd18a", cyan: "#8becda", blue: "#a5dafa", red: "#ff836d", violet: "#dfb3ff" }
const amberRule = "#a36c36"
const phosphor = "#a8f3bb"
const modules: ModuleSlotId[] = ["context", "soc-core", "vfs", "sandbox", "worker", "scene"]
const bus: Record<ModuleSlotId, string> = { context: "THREAD", "soc-core": "AGENT", vfs: "VFS", sandbox: "IFRAME", worker: "WORKER", scene: "SCENE" }
const columns: Record<ModuleSlotId, number> = { context: 0.10, "soc-core": 0.27, vfs: 0.44, sandbox: 0.60, worker: 0.76, scene: 0.92 }

function surface(name: string, w: number, h: number) {
	const canvas = document.createElement("canvas")
	canvas.width = w
	canvas.height = h
	const texture = new THREE.CanvasTexture(canvas)
	texture.colorSpace = THREE.SRGBColorSpace
	texture.name = name
	return texture
}

function grid(ctx: Ink, w: number, h: number, dx: number, dy: number, color: string, line = 1) {
	ctx.strokeStyle = color
	ctx.lineWidth = line
	ctx.beginPath()
	for (let x = 0; x <= w; x += dx) { ctx.moveTo(x, 0); ctx.lineTo(x, h) }
	for (let y = 0; y <= h; y += dy) { ctx.moveTo(0, y); ctx.lineTo(w, y) }
	ctx.stroke()
}

function text(ctx: Ink, value: string, x: number, y: number, size: number, color: string, width: number) {
	ctx.font = `600 ${size}px ui-monospace, Menlo, Consolas, monospace`
	ctx.fillStyle = color
	let label = value.replace(/\s+/g, " ").trim()
	if (ctx.measureText(label).width > width) {
		while (label.length && ctx.measureText(label + "…").width > width) label = label.slice(0, -1)
		label += "…"
	}
	ctx.fillText(label, x, y)
}

function ring(ctx: Ink, x: number, y: number, r: number, color: string) {
	ctx.strokeStyle = color
	ctx.beginPath()
	ctx.arc(x, y, r, 0, 2 * Math.PI)
	ctx.stroke()
}

function scale(ctx: Ink, x: number, y: number, width: number, height: number, divisions: number) {
	ctx.fillStyle = amberRule
	ctx.fillRect(x, y, width, 1)
	for (let i = 0; i <= divisions; i++) {
		const tick = i % 5 === 0 ? height : height / 2
		ctx.fillRect(x + (width - 1) * i / divisions, y - tick, 1.5, tick)
	}
}

function reading(snap: TraceSnapshot) {
	const { model, sandbox, probe } = snap.gate
	const states = getMagiStates(snap)
	const events = snap.events.slice(-20)
	const phase = (ev: LoopEvent) => ev.phase === "act" ? 3 : ev.phase === "reason" || ev.phase === "observe" ? 2 : 1
	const touches = (ev: LoopEvent, role: MagiRole) => magiRoleFor(ev.moduleId) === role || magiRoleFor(ev.fromModule) === role || magiRoleFor(ev.toModule) === role
	const pulses = (role: MagiRole) => events.map(ev => !touches(ev, role) ? 0 : ev.isError || ev.status === "error" ? -1 : phase(ev))
	const traces = { model: pulses("model"), context: pulses("context"), tools: pulses("tools") }
	const latest = events.at(-1)
	const fraction = modelMeterFraction(model)
	// An unknown Content-Length has no percentage. Its instrument displays a binary KiB register.
	const kib = model.transfer && !model.transfer.total ? Math.floor(model.transfer.loaded / 1024) : null
	const state = Object.values(states)
	const accent = state.includes("fault") ? ink.red : snap.pausedNextLabel ? ink.violet
		: snap.replaying ? ink.blue : snap.running || model.phase === "loading" ? ink.amber : ink.cyan
	const target = model.phase === "error" ? "soc-core" : sandbox === "error" ? "sandbox" : sandbox === "checking" ? probe === "worker" ? "worker" : "sandbox"
		: model.work || model.phase === "loading" ? "soc-core" : latest?.toModule
	const receipts = events.filter(e => (e.phase === "act" || e.phase === "observe") && magiRoleFor(e.moduleId) === "tools").slice(-3)
	const lastTool = receipts.at(-1)
	const mode = snap.pausedNextLabel ? "HOLD" : snap.replaying ? "REPLAY" : snap.completed ? "END TURN" : ""
	return { model, sandbox, sandboxDetail: snap.gate.sandboxDetail, sandboxProbe: snap.gate.sandboxProbe, probe, states, events, traces, fraction, kib, latest, receipts, lastTool, accent, target, mode, contextCount: snap.contextCount }
}
type Reading = ReturnType<typeof reading>

function scope(ctx: Ink, x: number, y: number, width: number, height: number, values: number[], color: string) {
	const base = y + height * 0.74
	ctx.strokeStyle = color
	ctx.lineWidth = Math.max(1.4, height * 0.037)
	ctx.beginPath()
	ctx.moveTo(x, base)
	const pitch = width / 20
	for (const [i, v] of values.entries()) {
		const px = x + i * pitch
		ctx.lineTo(px, base)
		ctx.lineTo(px + pitch * 0.25, base - v * height * 0.21)
		ctx.lineTo(px + pitch * 0.60, base - v * height * 0.21)
		ctx.lineTo(px + pitch * 0.78, base)
	}
	ctx.lineTo(x + width, base)
	ctx.stroke()
}

function register(ctx: Ink, x: number, y: number, width: number, height: number, kib: number | null, color: string) {
	if (kib === null) return
	const pitch = width / 20
	ctx.fillStyle = color
	for (let i = 0; i < 20; i++) {
		const on = Math.floor(kib / 2 ** (19 - i)) % 2
		ctx.fillRect(x + i * pitch, y + (on ? 0 : height * 0.78), pitch * 0.69, on ? height : height * 0.22)
	}
}

function bytes(n: number) {
	if (n < 1024) return Math.round(n) + " B"
	if (n < 1024 ** 2) return (n / 1024).toFixed(1) + " KiB"
	return (n / 1024 ** 2).toFixed(1) + " MiB"
}

function stationInfo(role: MagiRole, r: Reading) {
	const { model, lastTool, latest } = r
	if (role === "context") {
		return {
			unit: "MESSAGES", value: String(r.contextCount), compact: r.states.context === "fault" ? "STORE ERROR" : r.contextCount + " MSG",
			title: latest ? bus[latest.fromModule] + " → " + bus[latest.toModule] : "",
			detail: latest ? latest.messageRole + "  /  " + latest.phase + "  /  " + latest.id : "",
		}
	}
	if (role === "tools") {
		const probe = r.sandboxProbe
		let compact = probe ? "WORKER " + Math.round(probe.workerMs) + " ms" : r.probe?.toUpperCase() ?? "—"
		if (lastTool) compact = lastTool.isError || lastTool.status === "error" ? bus[lastTool.moduleId] + " ERROR"
			: lastTool.latencyMs === undefined ? bus[lastTool.moduleId] : Math.round(lastTool.latencyMs) + " ms"
		if (r.sandbox === "error") compact = "PROBE ERROR"
		return {
			unit: "", value: "", compact,
			title: r.sandbox === "error" ? r.sandboxDetail : lastTool?.detail.split("\n", 1)[0] ?? "",
			detail: lastTool ? lastTool.id + "  /  " + lastTool.status + "  /  " + lastTool.phase : "",
		}
	}

	const backend = model.backend?.toUpperCase() ?? "—"
	const last = r.events.filter(e => e.phase === "reason").at(-1)
	if (r.states.model === "fault") {
		const failed = model.phase === "error" ? model.detail : last?.isError ? last.detail : latest?.detail
		const compact = model.phase === "error" ? "LOAD ERROR" : "INFER ERROR"
		return { unit: model.modelId, value: compact, title: failed?.split("\n", 1)[0] ?? "", detail: last?.id ?? "", compact }
	}
	if (model.phase === "loading") {
		const transfer = model.transfer
		const value = transfer?.total ? Math.round(100 * (r.fraction ?? 0)) + "%" : transfer ? bytes(transfer.loaded) : "—"
		return {
			unit: "WEIGHT TRANSFER", value, title: model.detail,
			detail: transfer?.total ? bytes(transfer.loaded) + " / " + bytes(transfer.total) : model.modelId,
			compact: transfer ? value : "MODEL INIT",
		}
	}
	const candidates = model.work?.unit === "candidates" || (!model.work && last?.evaluatedOptions !== undefined)
	const observed = model.work?.generated ?? last?.evaluatedOptions ?? last?.generatedTokens
	if (observed !== undefined) {
		const compact = observed + (candidates ? (model.work ? " INDEXED" : " SCORED") : " TOKENS")
		const timing = last?.latencyMs === undefined ? "" : "  ·  " + Math.round(last.latencyMs) + " ms"
		return {
			unit: candidates ? "CANDIDATES" : "OUTPUT TOKENS", value: String(observed), compact,
			title: last?.title ?? model.modelId,
			detail: model.work ? backend + "  /  " + model.work.limit + (candidates ? " candidates" : " token limit") : backend + timing,
		}
	}
	return { unit: "BACKEND", value: backend, title: model.modelId, detail: last?.title ?? "", compact: backend }
}
type StationReading = ReturnType<typeof stationInfo>

// Seven physical segments per numeral. Digits are only lit for a measured count.
function counter(ctx: Ink, value: string, color: string) {
	if (!/^\d{1,4}%?$/.test(value)) {
		ctx.font = "bold 60px Menlo, Consolas, monospace"
		ctx.fillStyle = color
		ctx.fillText(value, 14, 139, 220)
		return
	}
	const paths = [[4,0,26,0], [29,4,29,24], [29,32,29,52], [4,56,26,56], [1,32,1,52], [1,4,1,24], [4,28,26,28]]
	const segments = ["012345", "12", "01643", "01623", "5612", "05623", "056432", "012", "0123456", "012356"]
	ctx.lineWidth = 5
	for (const [i, digit] of Array.from(value).entries()) {
		const x = 17 + i * 39
		if (digit === "%") { text(ctx, "%", x + 1, 137, 28, color, 40); continue }
		for (const [j, [x1,y1,x2,y2]] of paths.entries()) {
			ctx.strokeStyle = segments[Number(digit)].includes(String(j)) ? color : "#27291f"
			ctx.beginPath(); ctx.moveTo(x + x1, 83 + y1); ctx.lineTo(x + x2, 83 + y2); ctx.stroke()
		}
	}
}

function contextCircuit(ctx: Ink, r: Reading) {
	// Fixed ports keep the destinations legible when a turn takes a different route.
	const ports: Record<ModuleSlotId, [number, number]> = {
		context: [187, 70], "soc-core": [187, 131], vfs: [334, 70], sandbox: [334, 131], scene: [487, 70], worker: [487, 131],
	}
	const tail = r.events.slice(-8)
	for (const [i, event] of tail.entries()) {
		const [x1,y1] = ports[event.fromModule], [x2,y2] = ports[event.toModule]
		const color = event.isError ? ink.red : i === tail.length - 1 ? ink.amber : "#65b498"
		ctx.strokeStyle = color; ctx.lineWidth = i === tail.length - 1 ? 3 : 2
		const y = Math.min(y1, y2) - 15 - i % 3 * 3
		ctx.beginPath(); ctx.moveTo(x1 + 36, y1); ctx.lineTo(x1 + 36, y); ctx.lineTo(x2 + 22, y); ctx.lineTo(x2 + 22, y2); ctx.stroke()
	}
	for (const module of modules) {
		const [x,y] = ports[module]
		const involved = tail.some(e => e.fromModule === module || e.toModule === module)
		const active = module === r.latest?.toModule
		const stroke = active ? r.latest?.isError ? ink.red : ink.amber : involved ? phosphor : "#6a8d7b"
		ctx.fillStyle = active ? stroke : "#10201b"; ctx.fillRect(x, y, 73, 24)
		ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, 73, 24)
		text(ctx, bus[module], x + 5, y + 18, 16, active ? "#12201b" : stroke, 64)
	}
}

function station(ctx: Ink, role: MagiRole, r: Reading, fields: StationReading) {
	const state = r.states[role]
	const stateInk = "#" + MAGI_STATES[state].color.toString(16).padStart(6, "0")
	const signal = state === "fault" ? ink.red : phosphor
	ctx.fillStyle = "#0b1514"
	ctx.fillRect(0, 0, 576, 232)
	ctx.fillStyle = "#25302a"
	ctx.fillRect(12, 10, 552, 34)
	ctx.fillStyle = state === "fault" ? ink.red : "#e5aa64"
	ctx.beginPath()
	ctx.moveTo(12, 10); ctx.lineTo(79, 10); ctx.lineTo(66, 44); ctx.lineTo(12, 44); ctx.closePath(); ctx.fill()
	text(ctx, MAGI_UNITS[role].number, 22, 36, 28, "#19231f", 48)
	text(ctx, MAGI_UNITS[role].name, 86, 36, 25, "#ffdaa3", 240)
	const circuit = { model: "INFERENCE", context: "CONTEXT", tools: "TOOL I/O" }[role]
	const header = r.mode === "REPLAY" ? "TRACE REPLAY" : r.mode === "HOLD" && state === "hold" ? "STEP PAUSED" : circuit
	ctx.fillStyle = stateInk
	ctx.fillRect(371, 21, 5, 13)
	text(ctx, header, 385, 35, 21, stateInk, 175)

	if (role === "tools") {
		text(ctx, "SCOPE", 17, 69, 17, ink.amber, 80)
		text(ctx, "TRANSACTION", 135, 69, 17, ink.amber, 330)
		text(ctx, "MS", 489, 69, 17, ink.amber, 70)
		for (const [i, event] of r.receipts.entries()) {
			const y = 75 + i * 28
			const color = event.isError ? ink.red : event.phase === "observe" ? phosphor : "#b1cabc"
			ctx.fillStyle = event.phase === "observe" ? "#254139" : "#192924"
			ctx.fillRect(12, y, 552, 26)
			const scope = event.phase === "observe" && event.latencyMs !== undefined ? "TOOL TOTAL" : bus[event.moduleId]
			text(ctx, scope, 17, y + 20, 16, color, 110)
			text(ctx, (event.phase === "act" ? "→ " : "← ") + event.title, 135, y + 20, 18, color, 340)
			text(ctx, event.latencyMs === undefined ? "—" : String(Number(event.latencyMs.toFixed(1))), 489, y + 20, 20, color, 70)
		}
		if (!r.receipts.length && r.sandboxProbe) {
			const probe = r.sandboxProbe
			const measurements = [["IFRAME", "Isolation probe", probe.iframeMs], ["WORKER", "Worker round trip", probe.workerMs]] as const
			for (const [i, [port, operation, ms]] of measurements.entries()) {
				const y = 102 + i * 32
				text(ctx, port, 17, y, 18, signal, 108)
				text(ctx, operation, 135, y, 21, signal, 335)
				text(ctx, ms.toFixed(1), 489, y, 20, signal, 72)
			}
		} else if (!r.receipts.length && r.sandbox !== "error") {
			text(ctx, r.probe?.toUpperCase() ?? "IFRAME", 17, 108, 18, signal, 108)
			text(ctx, r.sandboxDetail, 135, 108, 19, signal, 420)
		}
	} else {
		text(ctx, fields.unit, 17, 70, 19, "#d1b184", 170)
		counter(ctx, fields.value, role === "model" && state !== "fault" ? ink.amber : signal)
		if (role === "context") contextCircuit(ctx, r)
		else {
			const timings = r.events.flatMap(e => e.phase === "reason" && e.latencyMs !== undefined ? [e.latencyMs] : []).slice(-8)
			ctx.fillStyle = "#102422"; ctx.fillRect(253, 56, 310, 77)
			if (timings.length) {
				const max = Math.max(...timings)
				text(ctx, "INFERENCE · MAX " + Math.round(max) + " ms", 264, 79, 18, "#c4dccb", 289)
				ctx.fillStyle = signal
				for (const [i, ms] of timings.entries()) {
					const height = max ? 35 * ms / max : 0
					ctx.fillRect(265 + 36 * i, 125 - height, 25, height)
				}
			} else {
				text(ctx, "WEIGHT FORMAT", 264, 79, 16, "#9ab4a7", 289)
				text(ctx, MODEL_DTYPE.toUpperCase(), 264, 120, 32, phosphor, 289)
			}
			if (r.fraction !== null) {
				for (let i = 0; i < 20; i++) {
					ctx.fillStyle = (i + 1) / 20 <= r.fraction ? ink.amber : "#39412f"
					ctx.fillRect(253 + i * 15.5, 143, 12, 12)
				}
			}
			register(ctx, 253, 143, 309, 12, r.kib, phosphor)
		}
	}
	ctx.fillStyle = amberRule
	ctx.fillRect(12, 166, 552, 1.5)
	text(ctx, fields.title, 16, 193, 24, state === "fault" ? ink.red : "#e7e6cd", 544)
	text(ctx, fields.detail, 16, 220, 18, "#aac1ae", 544)
}

function chartTable(ctx: Ink, r: Reading, readings: Record<MagiRole, StationReading>) {
	const sectors = {
		context: { x: 192, y: 24, boundary: [[96,9],[288,9],[288,62],[245,93],[139,93],[96,62]] },
		tools: { x: 99, y: 144, boundary: [[10,105],[112,105],[180,152],[180,215],[10,215]] },
		model: { x: 285, y: 144, boundary: [[272,105],[374,105],[374,215],[204,215],[204,152]] },
	}
	ctx.fillStyle = "#091724"
	ctx.fillRect(0, 0, 384, 224)
	ctx.strokeStyle = "#d5944c"
	ctx.lineWidth = 3
	ctx.beginPath()
	ctx.moveTo(192, 90); ctx.lineTo(192, 102)
	ctx.moveTo(109, 103); ctx.lineTo(155, 132); ctx.lineTo(229, 132); ctx.lineTo(275, 103)
	ctx.stroke()
	ctx.textAlign = "center"
	text(ctx, "MAGI", 192, 122, 24, "#ffbf70", 82)
	for (const role of MAGI_ROLES) {
		const { x, y, boundary } = sectors[role]
		const unit = MAGI_UNITS[role]
		const state = r.states[role]
		const { color } = MAGI_STATES[state]
		ctx.fillStyle = state === "ready" ? "#99c8dc" : state === "standby" ? "#71889d" : "#" + color.toString(16)
		ctx.strokeStyle = "#bd8b53"
		ctx.lineWidth = 1.5
		ctx.beginPath()
		ctx.moveTo(boundary[0][0], boundary[0][1])
		for (const [px, py] of boundary.slice(1)) ctx.lineTo(px, py)
		ctx.closePath()
		ctx.fill()
		ctx.stroke()
		text(ctx, unit.name + "·" + unit.number, x, y + 25, 20, "#102031", 158)
		text(ctx, readings[role].compact, x, y + 50, 18, "#152738", 150)
	}
}

// Each recorded transition runs between its two bus addresses.
function routes(ctx: Ink, w: number, h: number, r: Reading, color: string) {
	const tail = r.events.slice(-8)
	const lanes = 9
	ctx.lineWidth = Math.max(1.8, h * 0.006)
	for (const [i, ev] of tail.entries()) {
		const x = columns[ev.fromModule] * w, x2 = columns[ev.toModule] * w
		const y = (i + 1) * h / lanes
		ctx.strokeStyle = ev.isError || ev.status === "error" ? ink.red : color
		ctx.globalAlpha = 0.50 + 0.50 * (i + 1) / tail.length
		ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y); ctx.stroke()
		ctx.strokeRect(x - 3, y - 3, 6, 6)
		if (x === x2) ring(ctx, x2, y, 6, ctx.strokeStyle)
		else {
			const head = Math.sign(x2 - x) * Math.min(10, Math.abs(x2 - x) / 3)
			ctx.fillStyle = ctx.strokeStyle
			ctx.beginPath()
			ctx.moveTo(x2, y); ctx.lineTo(x2 - head, y - 4); ctx.lineTo(x2 - head, y + 4); ctx.closePath(); ctx.fill()
		}
	}
	ctx.globalAlpha = 1
	register(ctx, w * 0.18, h * 0.055, w * 0.44, h * 0.035, r.kib, color)
	for (const module of ["context", "soc-core", "sandbox"] as const) {
		const state = r.states[magiRoleFor(module)]
		if (state === "standby") continue
		const x = columns[module] * w, y = h * 0.96, s = Math.max(3, h * 0.014)
		ctx.strokeStyle = "#" + MAGI_STATES[state].color.toString(16)
		ctx.strokeRect(x - s * 2, y - s, 4 * s, 2 * s)
		ctx.fillStyle = ctx.strokeStyle
		if (state === "hold") {
			ctx.fillRect(x - s, y - s, s * 0.5, 2 * s)
			ctx.fillRect(x + s * 0.5, y - s, s * 0.5, 2 * s)
		} else if (state === "fault") {
			ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s)
			ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke()
		} else ctx.fillRect(x - s, y - s * 0.35, (state === "busy" ? 2 : 1) * s, s * 0.7)
	}
	if (r.target) {
		const x = columns[r.target] * w, y = (tail.length || 1) * h / lanes
		ring(ctx, x, y, 9 + (r.fraction ?? 0) * h * 0.15, r.accent)
		ctx.fillStyle = r.accent
		ctx.fillRect(x - 2, y - 2, 4, 4)
	}
}

function duration(ms: number) {
	return ms < 1000 ? Number(ms.toFixed(1)) + " ms" : (ms / 1000).toFixed(2) + " s"
}

// Summarize the three real startup measurements before the first trace exists.
function startupProfile(ctx: Ink, w: number, r: Reading) {
	const left = 68, width = w - 2 * left, pitch = width / 3
	const { model, sandboxProbe } = r
	const fault = model.phase === "error" || r.sandbox === "error"
	text(ctx, fault ? "STARTUP ERROR" : "STARTUP PROFILE", left, 47, 23, fault ? ink.red : ink.amber, width * 0.45)
	ctx.textAlign = "right"
	text(ctx, [model.modelId, MODEL_DTYPE.toUpperCase(), model.backend?.toUpperCase()].filter(Boolean).join("  /  "),
		w - left, 47, 22, "#b5d2d9", width * 0.63)
	ctx.textAlign = "left"
	ctx.fillStyle = "#64829b"; ctx.fillRect(left, 60, width, 1.5)
	if (fault) {
		text(ctx, model.phase === "error" ? "Model initialization" : "Sandbox isolation probe", left, 116, 34, ink.red, width)
		text(ctx, model.phase === "error" ? model.detail : r.sandboxDetail, left, 170, 23, "#e7d8cb", width)
		return
	}

	const transfer = model.phase === "loading" ? model.transfer : null
	const sample = [
		{ name: transfer ? "WEIGHT TRANSFER" : "MODEL INIT",
			value: transfer ? bytes(transfer.loaded) : model.loadMs === undefined ? "—" : duration(model.loadMs),
			note: model.phase === "loading" ? model.detail : "ONNX session" },
		{ name: "IFRAME PROBE", value: sandboxProbe ? duration(sandboxProbe.iframeMs) : "—",
			note: sandboxProbe ? "Origin: null" : r.probe === "iframe" ? "Checking isolation" : "" },
		{ name: "WORKER PROBE", value: sandboxProbe ? duration(sandboxProbe.workerMs) : "—",
			note: sandboxProbe ? "Web Crypto SHA-256" : r.probe === "worker" ? "Computing digest" : "" },
	]
	for (const [i, { name, value, note }] of sample.entries()) {
		const x = left + i * pitch + 10
		if (i) { ctx.fillStyle = "#496783"; ctx.fillRect(x - 14, 82, 1, 116) }
		text(ctx, name, x, 99, 21, "#afc8d7", pitch - 26)
		text(ctx, value, x, 151, 39, value === "—" ? "#8c9fae" : phosphor, pitch - 26)
		text(ctx, note, x, 190, 19, "#b7d3d8", pitch - 26)
	}
	if (transfer?.total) {
		ctx.fillStyle = "#365666"; ctx.fillRect(left + 10, 201, pitch - 30, 4)
		ctx.fillStyle = ink.amber; ctx.fillRect(left + 10, 201, (pitch - 30) * (r.fraction ?? 0), 4)
	}
}

function upperProjection(ctx: Ink, w: number, h: number, r: Reading) {
	const cut = 54
	ctx.beginPath()
	ctx.moveTo(cut, 4); ctx.lineTo(w - cut, 4); ctx.lineTo(w - 4, cut); ctx.lineTo(w - 4, h - cut)
	ctx.lineTo(w - cut, h - 4); ctx.lineTo(cut, h - 4); ctx.lineTo(4, h - cut); ctx.lineTo(4, cut)
	ctx.closePath()
	const field = ctx.createLinearGradient(0, 0, 0, h)
	field.addColorStop(0, "#192650"); field.addColorStop(0.46, "#16365a"); field.addColorStop(1, "#080f21")
	ctx.fillStyle = field; ctx.fill()
	ctx.strokeStyle = "#58829b"; ctx.lineWidth = 2; ctx.stroke(); ctx.clip()
	ctx.strokeStyle = "rgba(116,163,195,0.25)"; ctx.lineWidth = 1.4
	ctx.beginPath()
	for (let k = -h; k < w + h; k += 48) {
		ctx.moveTo(k, 0); ctx.lineTo(k + h, h); ctx.moveTo(k + h, 0); ctx.lineTo(k, h)
	}
	ctx.stroke()

	if (!r.latest || r.model.phase !== "ready" || r.sandbox !== "ready") {
		startupProfile(ctx, w, r)
		return
	}

	ctx.translate(cut, 0)
	const width = w - 2 * cut
	const recent = r.events.slice(-8)
	for (const module of modules) {
		const port = columns[module] * width
		const used = recent.some(e => e.fromModule === module || e.toModule === module)
		const color = module === r.latest.toModule ? r.accent : used ? "#abd9cf" : "#7199b0"
		ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath()
		ctx.moveTo(port, 47); ctx.lineTo(port, 58); ctx.stroke()
		ctx.strokeStyle = used ? "rgba(176,207,191,0.38)" : "rgba(121,157,175,0.22)"
		ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(port, 58); ctx.lineTo(port, h - 60); ctx.stroke()
		ctx.textAlign = "center"; text(ctx, bus[module], port, 39, 23, color, 96)
	}
	ctx.textAlign = "left"
	ctx.save(); ctx.translate(0, 55); routes(ctx, width, h - 115, r, ink.amber); ctx.restore()
	ctx.fillStyle = "#10243b"; ctx.fillRect(0, h - 49, width, 37)
	const receipt = r.events.at(-2)
	const event = r.latest.phase === "final" && receipt?.phase === "observe" && Boolean(receipt.isError) === Boolean(r.latest.isError) ? receipt : r.latest
	const phase = { intake: "INPUT", reason: "INFERENCE", act: "CALL", observe: "RETURN", final: "TURN" }[event.phase]
	const work = r.model.work
	const reading = work ? work.generated + "/" + work.limit + (work.unit === "candidates" ? " options" : " tokens")
		: event.latencyMs === undefined ? "" : duration(event.latencyMs)
	text(ctx, (event.isError ? "ERROR" : phase) + "  /  " + event.title, 12, h - 23, 24, event.isError ? ink.red : "#e7d0a2", width - (reading ? 234 : 28))
	ctx.textAlign = "right"
	text(ctx, reading, width - 12, h - 23, 23, phosphor, 207)
}

export class CommandDisplays {
	readonly main = surface("command-terminal", 1280, 520)
	readonly stations = { model: surface("station-model", 576, 232), context: surface("station-context", 576, 232), tools: surface("station-tools", 576, 232) }
	readonly rear = surface("rear", 1024, 256)
	readonly chart = surface("chart", 384, 224)
	readonly diamond = surface("diamond", 960, 240)
	readonly grid = surface("grid", 512, 512)
	readonly ribbon = surface("ribbon", 1024, 128)
	private keys = new Map<THREE.CanvasTexture, string>()
	private wallFrame?: TerminalScreen
	private wallGate?: TraceSnapshot["gate"]

	updateTerminal(frame: TerminalScreen, gate: TraceSnapshot["gate"]): boolean {
		if (this.wallFrame === frame && this.wallGate === gate) return false
		this.wallFrame = frame
		this.wallGate = gate
		const canvas: HTMLCanvasElement = this.main.image
		drawTerminal(canvas.getContext("2d")!, frame, gate)
		this.main.needsUpdate = true
		return true
	}

	private paint(texture: THREE.CanvasTexture, key: string, draw: (ctx: Ink, w: number, h: number) => void) {
		if (this.keys.get(texture) === key) return
		const canvas: HTMLCanvasElement = texture.image
		const ctx = canvas.getContext("2d")!
		ctx.clearRect(0, 0, canvas.width, canvas.height)
		ctx.save()
		draw(ctx, canvas.width, canvas.height)
		ctx.restore()
		this.keys.set(texture, key)
		texture.needsUpdate = true
	}

	update(snap: TraceSnapshot): void {
		const r = reading(snap)
		const routeKey = [r.target, r.accent, r.kib, ...Object.values(r.states), Math.round((r.fraction ?? -1) * 64),
			...r.events.map(e => e.fromModule + "/" + e.toModule + (e.isError || e.status === "error" ? "!" : ""))].join("|")
		const readings = { model: stationInfo("model", r), context: stationInfo("context", r), tools: stationInfo("tools", r) }
		for (const role of MAGI_ROLES) {
			const fields = readings[role]
			const panel = role === "context" ? r.events.slice(-8).map(e => [e.fromModule, e.toModule, e.isError])
				: role === "tools" ? [r.probe, r.sandbox, r.sandboxDetail, r.sandboxProbe, ...r.receipts.map(e => [e.moduleId, e.phase, e.title, e.latencyMs, e.isError])]
				: [r.events.filter(e => e.phase === "reason").map(e => e.latencyMs), r.fraction, r.kib]
			this.paint(this.stations[role], JSON.stringify([fields, r.mode, r.states[role], panel]),
				ctx => station(ctx, role, r, fields))
		}

		const upperKey = JSON.stringify([routeKey, r.model, r.sandbox, r.sandboxProbe, r.probe, r.sandboxDetail,
			r.latest?.phase, r.latest?.title, r.latest?.latencyMs, r.lastTool?.title, r.lastTool?.latencyMs])
		this.paint(this.diamond, upperKey, (ctx, w, h) => upperProjection(ctx, w, h, r))
		this.paint(this.grid, routeKey, (ctx, w, h) => {
			grid(ctx, w, h, w / 8, h / 10, "rgba(232,177,104,0.62)", 1.8)
			ctx.fillStyle = "#ffe3aa"
			for (let x = 1; x < 8; x += 2) for (let y = 1; y < 10; y += 2) {
				ctx.fillRect(w * x / 8 - 6, h * y / 10 - 1.5, 12, 3)
				ctx.fillRect(w * x / 8 - 1.5, h * y / 10 - 6, 3, 12)
			}
			routes(ctx, w, h, r, ink.cyan)
		})
		this.paint(this.chart, JSON.stringify(MAGI_ROLES.map(role => [r.states[role], readings[role].compact])), ctx => chartTable(ctx, r, readings))

		const scopeKey = JSON.stringify([r.traces, r.states, r.target, r.accent, r.kib, Math.round((r.fraction ?? -1) * 64)])
		this.paint(this.rear, [this.chart.version, ...MAGI_ROLES.map(role => this.stations[role].version)].join("|"), (ctx, w, h) => {
			const sky = ctx.createLinearGradient(0, 0, 0, h)
			sky.addColorStop(0, "#23395d"); sky.addColorStop(0.67, "#6394af"); sky.addColorStop(1, "#9eb2bd")
			ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h)
			grid(ctx, w, h, 28, 21, "#67899d")
			// Each UV crop is a separate terminal recessed in the real wall.
			for (const [role, x, y] of [["model", 215, 26], ["context", 588, 26], ["tools", 90, 150]] as const) {
				ctx.drawImage(this.stations[role].image, x, y, 208, 72)
			}
			ctx.drawImage(this.chart.image, 710, 152, 205, 79)
		})
		this.paint(this.ribbon, scopeKey, (ctx, w, h) => {
			for (const [i, role] of MAGI_ROLES.entries()) {
				const x = 20 + i * w / 3
				ctx.fillStyle = "rgba(30,58,84,0.62)"
				ctx.fillRect(x, 38, w / 3 - 42, 54)
				scale(ctx, x + 4, 90, w / 3 - 50, 5, 10)
				scope(ctx, x + 4, 40, w / 3 - 50, 50, r.traces[role],
					"#" + MAGI_STATES[r.states[role]].color.toString(16))
				if (role === "model") register(ctx, x, h * 0.71, w / 3 - 42, 7, r.kib, r.accent)
				if (role === "model" && r.fraction !== null) {
					ctx.fillStyle = r.accent
					ctx.fillRect(x, h * 0.71, (w / 3 - 42) * r.fraction, 5)
				}
			}
		})
	}

	dispose() {
		for (const texture of [this.main, ...Object.values(this.stations), this.chart, this.rear, this.diamond, this.grid, this.ribbon]) texture.dispose()
		this.keys.clear()
	}
}
