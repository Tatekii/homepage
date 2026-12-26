import { MODEL_DTYPE, MODEL_ID } from "../config/localModel"
import type { RuntimeGate } from "../thread/ThreadGraph"
import type { TerminalScreen } from "../ui/terminal"

const amber = "#ffbc76", green = "#a7efb3", paper = "#e0ead9", muted = "#93ae9b", fault = "#ff816b"
const mono = 'Menlo, Consolas, "PingFang SC", monospace'
const condensed = '"Avenir Next Condensed", "Arial Narrow", sans-serif'

// Keep the monospace letterforms intact when a terminal row exceeds the glass.
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, tail = false): string {
	if (ctx.measureText(text).width <= width) return text
	const chars = Array.from(text)
	let low = 0, high = chars.length
	const cut = (n: number) => tail ? "…" + chars.slice(chars.length - n).join("") : chars.slice(0, n).join("") + "…"
	while (low < high) {
		const mid = Math.ceil((low + high) / 2)
		if (ctx.measureText(cut(mid)).width <= width) low = mid
		else high = mid - 1
	}
	return cut(low)
}

export function drawTerminal(ctx: CanvasRenderingContext2D, screen: TerminalScreen, gate: RuntimeGate): void {
	const { width: w, height: h } = ctx.canvas
	const color = screen.signal === "error" ? fault : screen.signal === "ready" ? green : amber
	const work = gate.model.work
	const margin = 27, rail = Math.round(w * 0.77)
	const bodyWidth = (work || gate.probe ? rail : w) - 2 * margin
	const print = (value: string, x: number, y: number, font: string, ink: string, width: number) => {
		ctx.font = font
		ctx.fillStyle = ink
		ctx.fillText(fit(ctx, value, width), x, y)
	}
	ctx.fillStyle = "#091413"
	ctx.fillRect(0, 0, w, h)
	ctx.fillStyle = "#252f28"
	ctx.fillRect(0, 0, w, 67)
	ctx.fillStyle = amber
	ctx.beginPath()
	ctx.moveTo(0, 0); ctx.lineTo(193, 0); ctx.lineTo(163, 67); ctx.lineTo(0, 67); ctx.closePath(); ctx.fill()
	print("MAGI", margin, 51, '900 51px ' + condensed, "#17201c", 134)
	print("SESSION TRANSCRIPT", 203, 47, '800 36px ' + condensed, paper, w * 0.52)
	ctx.textAlign = "right"
	const backend = [gate.model.backend, MODEL_DTYPE].filter(Boolean).join(" / ").toUpperCase()
	print(backend, w - margin, 45, 'bold 28px ' + mono, color, w * 0.28)
	ctx.textAlign = "left"

	if (work || gate.probe) {
		const side = rail + 21, sideWidth = w - side - margin
		ctx.fillStyle = "#22392f"
		ctx.fillRect(rail, 82, 2, h - 175)
		if (work) {
			print(work.unit === "candidates" ? "OPTIONS INDEXED" : "TOKENS GENERATED", side, 117, 'bold 24px ' + condensed, amber, sideWidth)
			print(work.generated + " / " + work.limit, side, 164, 'bold 36px ' + mono, green, sideWidth)
		} else {
			print("SANDBOX SELF-TEST", side, 117, 'bold 24px ' + condensed, amber, sideWidth)
			print(gate.probe === "iframe" ? "Iframe isolation" : "Worker dispatch", side, 164, 'bold 23px ' + mono, paper, sideWidth)
		}
	}

	if (screen.startup || !screen.entries.length) {
		const heading = screen.startup && screen.signal === "error" ? screen.status : screen.startup ?? MODEL_ID
		print(heading, margin, 127,
			'bold 36px ' + mono, screen.signal === "error" ? fault : amber, bodyWidth)
		ctx.fillStyle = "#3c5345"
		ctx.fillRect(margin, 149, bodyWidth, 2)
	}
	if (screen.startup) {
		const showSandbox = gate.model.phase === "ready" || (gate.sandbox === "error" && gate.model.phase !== "error")
		const detail = showSandbox ? gate.sandboxDetail : gate.model.detail
		print(detail, margin, 198, '600 26px ' + mono, screen.signal === "error" ? fault : muted, bodyWidth)
		const transfer = gate.model.transfer
		if (transfer && screen.signal !== "error") {
			const size = (n: number) => (n / 1048576).toFixed(1)
			const amount = transfer.total ? size(transfer.loaded) + " / " + size(transfer.total) : size(transfer.loaded)
			print(amount + " MiB", margin, 390, '600 28px ' + mono, paper, bodyWidth)
		}
		if (screen.percent !== null) {
			print(screen.percent + "%", margin, 284, '800 95px ' + condensed, green, bodyWidth)
			const segments = 40, pitch = bodyWidth / segments
			for (let i = 0; i < segments; i++) {
				ctx.fillStyle = 100 * (i + 1) <= segments * screen.percent ? green : "#26392d"
				ctx.fillRect(margin + i * pitch, 319, pitch - 4, 20)
			}
		}
	} else if (screen.entries.length) {
		const rows = screen.entries.flatMap(entry =>
			entry.text.split(/\r?\n/).filter(row => row.trim()).map(text => ({ entry, text })),
		).slice(-9)
		const command = screen.entries[screen.entries.map(e => e.kind).lastIndexOf("command")]
		// Pin the initiating command only when a long result has scrolled it off the glass.
		if (command && !rows.some(row => row.entry === command)) rows[0] = { entry: command, text: command.text }
		for (const [i, { entry, text }] of rows.entries()) {
			const y = 124 + i * 38
			if (entry.kind === "command") {
				print("> " + text, margin, y, 'bold 34px ' + mono, amber, bodyWidth)
				ctx.fillStyle = "#3c5345"
				ctx.fillRect(margin, y + 9, bodyWidth, 2)
				continue
			}
			const ink = entry.kind === "error" ? fault : entry.kind === "question" || entry.kind === "choice" ? amber
				: entry.kind === "tool" || entry.kind === "link" ? green : paper
			print(text, margin, y, '600 26px ' + mono, ink, bodyWidth)
		}
	} else if (gate.sandboxProbe) {
		print('iframe.origin            "null"', margin, 209, '600 30px ' + mono, green, bodyWidth)
		print("parent.document          access blocked", margin, 258, '600 30px ' + mono, muted, bodyWidth)
		print("worker.crypto.subtle     SHA-256", margin, 307, '600 30px ' + mono, muted, bodyWidth)
	}

	ctx.fillStyle = "#223127"
	ctx.fillRect(0, h - 65, w, 65)
	ctx.fillStyle = color
	// From the bridge the two vice stations mask the lower corners of the glass.
	const inputX = Math.round(w * 0.29)
	ctx.fillRect(inputX - 18, h - 54, 4, 40)
	if (!screen.startup) {
		ctx.font = 'bold 35px ' + mono
		const input = "> " + fit(ctx, screen.draft, w * 0.43 - ctx.measureText("> ").width, true)
		ctx.fillText(input, inputX, h - 21)
		ctx.fillRect(inputX + ctx.measureText(input).width + 6, h - 46, 15, 28)
	}
}
