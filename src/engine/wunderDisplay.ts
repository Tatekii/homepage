import * as THREE from "three"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import type { CommandDisplays } from "./commandDisplays"
import { modelMeterFraction } from "../sandbox/LocalModelClient"
import { MAGI_ROLES, MAGI_STATES, getMagiStates } from "./magiIndicators"

// Wrap the optical readouts around the spherical projection surface. The
// characters and bearing marks are fixed in world space, not on the camera.
function patch(name: string, map: THREE.Texture, angle: number, pitch: number, width: number, height: number, radius = 20) {
	const g = new THREE.PlaneGeometry(1, 1, Math.ceil(width * 1.2), Math.ceil(height))
	const points = g.attributes.position
	const rad = THREE.MathUtils.degToRad
	for (let i = 0; i < points.count; i++) {
		const u = rad(points.getX(i) * width), v = rad(points.getY(i) * height)
		points.setXYZ(i, radius * Math.sin(u) * Math.cos(v), radius * Math.sin(v), radius * (1 - Math.cos(u) * Math.cos(v)))
	}
	const surface = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }))
	surface.name = name
	surface.rotation.set(rad(pitch), -rad(angle), 0, "YXZ")
	surface.position.set(0, 0, -radius).applyEuler(surface.rotation)
	surface.position.y += 3
	return surface
}

function canvas(w: number, h: number) {
	const sheet = document.createElement("canvas")
	sheet.width = w
	sheet.height = h
	const t = new THREE.CanvasTexture(sheet)
	t.colorSpace = THREE.SRGBColorSpace
	t.anisotropy = 4
	return { ctx: sheet.getContext("2d")!, map: t }
}

// The concentric segments display actual model loading / token budget,
// thread depth and tool count. The inner marks are individual trace events.
export class FlightDisplay {
	private readonly dial = canvas(1536, 768)
	private readonly thermal = canvas(512, 512)
	private readonly panels = new Map<THREE.CanvasTexture, ReturnType<typeof canvas> & { version: number }>()

	// The display shell has its own phosphor, trim and masking. Repaint a tile
	// only when its corresponding cockpit instrument changes.
	private tile(source: THREE.CanvasTexture) {
		const plate = { ...canvas(source.image.width + 36, source.image.height + 36), version: -1 }
		this.panels.set(source, plate)
		return plate.map
	}

	refresh() {
		for (const [source, panel] of this.panels) {
			if (panel.version === source.version) continue
			panel.version = source.version
			const { ctx, map } = panel
			const w = ctx.canvas.width, h = ctx.canvas.height
			ctx.clearRect(0, 0, w, h)
			ctx.beginPath()
			ctx.moveTo(3, 32)
			ctx.lineTo(32, 3)
			ctx.lineTo(w - 3, 3)
			ctx.lineTo(w - 3, h - 32)
			ctx.lineTo(w - 32, h - 3)
			ctx.lineTo(3, h - 3)
			ctx.closePath()
			ctx.fillStyle = "#091625b3"
			ctx.fill()
			ctx.strokeStyle = "#ffc36f"
			ctx.lineWidth = 3
			ctx.stroke()
			ctx.drawImage(source.image, 18, 18)
			ctx.fillStyle = "#05172821"
			for (let j = 18; j < h - 18; j += 4) ctx.fillRect(18, j, w - 36, 2)
			ctx.fillStyle = "#ffb051"
			ctx.fillRect(37, 3, w * .33, 6)
			ctx.fillRect(w * .61, h - 9, w * .31, 6)
			for (let i = 0; i < 6; i++) ctx.fillRect(25 + i * 16, h - 11, 10, 7)
			map.needsUpdate = true
		}
	}
	readonly layers
	constructor(scene: THREE.Scene, displays: CommandDisplays) {
		const traffic = patch("traffic", this.dial.map, -16.65, 0.26, 63, 31)
		const grid = patch("grid", this.tile(displays.grid), -95, -4.5, 22, 22)
		const heat = patch("heat", this.thermal.map, 101, 17.5, 23, 23)
		const diamond = patch("diamond", displays.diamond, 72, 10, 24, 9.4)
		diamond.renderOrder = 1
		this.layers = { traffic, grid, heat, diamond }
		for (const panel of Object.values(this.layers)) scene.add(panel)
		const terminal = patch("terminal", this.tile(displays.main), -80, 10, 23, 10.6, 19)
		terminal.material.opacity = 0.88
		terminal.renderOrder = 1
		scene.add(terminal)
		for (const [i, role] of MAGI_ROLES.entries()) {
			const screen = patch("flight-" + role, this.tile(displays.stations[role]), (i - 1) * 21, 34, 17.6, 7.65, 19.7)
			screen.renderOrder = 1
			screen.material.opacity = 0.82
			scene.add(screen)
		}
		for (const side of [-1, 1]) {
			const scope = patch(side < 0 ? "port-scope" : "starboard-scope", displays.ribbon, side * 82, -14, 24, 3.1)
			scene.add(scope)
		}
	}

	dispose() {
		this.dial.map.dispose()
		this.thermal.map.dispose()
		for (const { map } of this.panels.values()) map.dispose()
	}

	private latency(snap: TraceSnapshot) {
		const { ctx, map } = this.thermal
		const timings = snap.events.flatMap(record => record.latencyMs === undefined ? [] : [record.latencyMs])
		if (!timings.length && snap.gate.sandboxProbe) timings.push(snap.gate.sandboxProbe.iframeMs, snap.gate.sandboxProbe.workerMs)
		ctx.clearRect(0, 0, 512, 512)
		ctx.save()
		ctx.translate(256, 256)
		ctx.strokeStyle = "#ffc76f"
		ctx.lineWidth = 3
		ctx.beginPath()
		ctx.arc(0, 0, 247, 0, 2 * Math.PI)
		ctx.fillStyle = "#122039aa"
		ctx.fill()
		ctx.stroke()
		ctx.strokeStyle = "#f1d99780"
		for (const radius of [105, 137, 169, 201, 228]) {
			ctx.beginPath()
			ctx.arc(0, 0, radius, 0, 2 * Math.PI)
			ctx.stroke()
		}
		const bars = timings.slice(-32)
		for (let i = 0; i < 128; i++) {
			ctx.fillStyle = i % 4 ? "#ffb862" : "#fff0ba"
			ctx.fillRect(-1.5, -239, 3, i % 4 ? 7 : 16)
			if (i % 4 === 0) {
				ctx.fillStyle = "#f0c77483"
				ctx.fillRect(-1, -204, 2, 101)
				const ms = bars[i / 4]
				if (ms !== undefined) {
					const size = Math.min(109, 9 + Math.log1p(ms) * 13)
					ctx.fillStyle = ms > 500 ? "#ff5547" : ms > 80 ? "#ffc258" : "#98ffe8"
					ctx.fillRect(4, -105 - size, 12, size)
				}
			}
			ctx.rotate(Math.PI / 64)
		}
		ctx.restore()
		ctx.fillStyle = "#ffda99"
		ctx.textAlign = "center"
		ctx.font = "bold 19px monospace"
		ctx.fillText("LATENCY / MS", 256, 238)
		ctx.font = "bold 40px monospace"
		ctx.fillStyle = "#b9ffdf"
		ctx.fillText(timings.at(-1)?.toFixed(1) ?? "–", 256, 288, 170)
		map.needsUpdate = true
	}

	update(snap: TraceSnapshot) {
		this.latency(snap)
		const { ctx, map } = this.dial
		ctx.clearRect(0, 0, 1536, 768)
		ctx.save()
		ctx.translate(768, 384)
		const amber = "#ffab26", light = "#ffefbb"
		ctx.fillStyle = "#1d213c45"
		ctx.beginPath()
		ctx.arc(0, 0, 54, 0, Math.PI * 2)
		ctx.fill()
		ctx.shadowColor = "#ff5a04"
		ctx.shadowBlur = 18
		ctx.shadowOffsetY = 1
		const line = (x: number, y: number, u: number, v: number, w = 2, c = amber) => {
			ctx.beginPath()
			ctx.moveTo(x, y)
			ctx.lineTo(u, v)
			ctx.lineWidth = w
			ctx.strokeStyle = c
			ctx.stroke()
		}
		const arc = (r: number, start: number, end: number, w: number, color: string) => {
			ctx.beginPath()
			ctx.arc(0, 0, r, start, end)
			ctx.strokeStyle = color
			ctx.lineWidth = w
			ctx.stroke()
		}
		// The amber graticule carries a node at each recorded handoff.
		// The upper arc advances with model startup, then tracks the live turn.
		const start = -Math.PI * .83
		arc(351, start, -.17 * Math.PI, 2.8, "#ffa828")
		const loaded = modelMeterFraction(snap.gate.model) ?? 0
		arc(341, start, start + loaded * Math.PI * .66, 4.1, "#fff7a9")
		for (let i = -20; i <= 20; i++) {
			const a = i * .052
			const r = i % 5 ? 360 : 370
			line(352 * Math.sin(a), -352 * Math.cos(a), r * Math.sin(a), -r * Math.cos(a), 2, "#ffad62")
		}
		for (const s of [-1, 1]) {
			arc(583, s < 0 ? 2.54 : -.6, s < 0 ? 3.74 : .6, 3.4, "#f48d28")
			for (let i = -28; i <= 28; i++) {
				const x = s * Math.cos(i * 0.021), y = Math.sin(i * 0.021)
				const r = i % 5 ? 496 : 482
				line(x*r, y*r, x*509, y*509, 2.2, "#dc7b3e")
			}
			for (const x of [152, 332]) {
				line(s*x, -328, s*x, 245, 4.4, "#ffb733")
				line(s*x-16,-79,s*x+16,-79,3,light)
				line(s*x,-95,s*x,-63,3,light)
			}
			line(s*25,-79,s*529,-79,4.3,"#ff9809")
			line(s*76,16,s*703,16,2.2)
			line(s*68,72,s*729,72,2.6,"#24ef6c")
			const events = snap.events.filter(e => (e.direction === "in") === (s < 0)).slice(-10)
			for (const [i, event] of events.entries()) {
				const x = s*(108 + i*40)
				const c = event.isError ? "#ff2e28" : "#70ffc5"
				line(x-6,64,x,76,3,c)
				line(x,76,x+6,64,3,c)
				line(x+6,64,x-6,64,3,c)
			}
		}
		// The bright line is a pitch cue. Its knots follow the active agent trace.
		ctx.shadowColor = "#ff7a00"
		ctx.shadowBlur = 26
		line(-86,10,64,-270,4.5,"#ffc336")
		line(-384,-120,310,154,6,"#ffb51a")
		line(-384,-120,310,154,1.4,"#fff477")
		for (const x of [-384, -218, 0, 217, 310]) {
			const y = -120+(x+384)*274/694
			const glow = ctx.createRadialGradient(x,y,0,x,y,30)
			glow.addColorStop(0,"#fff3a5")
			glow.addColorStop(.21,"#ff9900bb")
			glow.addColorStop(1,"#ff580000")
			ctx.fillStyle = glow
			ctx.fillRect(x-38,y-38,76,76)
		}
		for (const x of [-332,-152,152,332]) {
			for (const y of [-79,72]) {
				const light = ctx.createRadialGradient(x,y,0,x,y,37)
				light.addColorStop(0,"#fffe93")
				light.addColorStop(.13,"#ffb30aa1")
				light.addColorStop(1,"#fa630000")
				ctx.fillStyle = light
				ctx.fillRect(x-53,y-53,106,106)
			}
		}
		ctx.shadowBlur = 3
		ctx.textAlign = "center"
		ctx.font = "bold 18px monospace"
		ctx.fillStyle = light
		ctx.scale(.39,.39)
		for (const sign of [-1, 1]) {
			line(sign * 176, 0, sign * 576, 0, 2.4)
			line(sign * 176, 5, sign * 576, 5, 1)
			for (let i = 12; i <= 35; i++) {
				const long = i % 5 === 0, x = i * sign * 16
				line(x, 0, x, long ? -22 : -8, long ? 3 : 1.5, long ? light : amber)
				if (long) ctx.fillText(String((360 + sign * i) % 360).padStart(3, "0"), x, -28)
			}
			for (let i = -2; i <= 2; i++) {
				if (!i) continue
				const y = i * 62
				line(170 * sign, y, sign * 216, y, 1.5, amber)
				line(170 * sign, y, sign * 170, y - Math.sign(y) * 9)
			}
			line(sign * 62, 0, sign * 12, 0, 3, light)
			line(0, sign * 26, 0, sign * 12, 3, light)
		}
		const values = [modelMeterFraction(snap.gate.model) ?? 0, Math.min(1, snap.contextCount / 32),
			Math.min(1, snap.events.filter(e => e.phase === "act").length / 8)]
		const states = getMagiStates(snap)
		for (const [i, role] of MAGI_ROLES.entries()) {
			const base = (i - 1) * 2 * Math.PI / 3 - Math.PI / 2
			const tone = "#" + MAGI_STATES[states[role]].color.toString(16)
			arc(127, base - 0.98, base + 0.98, 2, amber)
			arc(110, base - 0.94, base + 0.94, 8, "#54142c65")
			arc(110, base - 0.94, base - 0.94 + 1.88 * values[i], 8, tone)
			arc(100, base - 0.98, base + 0.98, 2.5, light)
			arc(56, base - 0.51, base + 0.51, 4, amber)
		}
		for (let i = 0; i < 72; i++) {
			ctx.rotate(Math.PI / 36)
			line(0, -134, 0, i % 6 === 5 ? -152 : -140, i % 6 === 5 ? 4 : 1.5, light)
		}
		for (const [i, event] of snap.events.slice(-16).entries()) {
			const angle = i * Math.PI / 8 - Math.PI / 2
			arc(78, angle, angle + 0.3, 5, event.isError ? "#ff3220" : event.phase === "reason" ? light : "#9affdb")
		}
		ctx.restore()
		map.needsUpdate = true
	}
}
