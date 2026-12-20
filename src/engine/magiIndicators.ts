import * as THREE from "three"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import type { ModuleSlotId } from "../thread/ThreadGraph"

export type MagiState = "standby" | "ready" | "busy" | "hold" | "fault"
export const MAGI_UNITS = {
	model:   { number: "01", name: "MELCHIOR" },
	context: { number: "02", name: "BALTHASAR" },
	tools:   { number: "03", name: "CASPER" },
} as const
export type MagiRole = keyof typeof MAGI_UNITS
export const MAGI_ROLES = Object.keys(MAGI_UNITS) as MagiRole[]

export const MAGI_STATES = {
	standby: { color: 0x9bbbd0, label: "STANDBY", mode: 0 },
	ready:   { color: 0x8de5ba, label: "READY",   mode: 1 },
	busy:    { color: 0xffbc60, label: "ACTIVE",  mode: 2 },
	hold:    { color: 0xe6aeff, label: "HOLD",    mode: 3 },
	fault:   { color: 0xff6154, label: "FAULT",   mode: 4 },
} as const

export function magiRoleFor(module: ModuleSlotId): MagiRole {
	return module === "soc-core" ? "model" : module === "context" ? "context" : "tools"
}

// Device gates describe availability. Events describe the current or replayed operation.
export function getMagiStates(snap: TraceSnapshot): Record<MagiRole, MagiState> {
	const { model, sandbox, armed } = snap.gate
	const states: Record<MagiRole, MagiState> = {
		model: model.work || model.phase === "loading" ? "busy" : model.phase === "ready" ? "ready" : "standby",
		context: armed || snap.contextCount || snap.events.length ? "ready" : "standby",
		tools: sandbox === "checking" ? "busy" : sandbox === "ready" ? "ready" : "standby",
	}
	const ev = snap.events.at(-1)
	if (ev && (snap.running || snap.replaying)) {
		const activity = snap.pausedNextLabel ? "hold" : "busy"
		states[magiRoleFor(ev.moduleId)] = activity
		// Inference reads the thread; a tool observation writes a result back to it.
		if (ev.phase === "observe" || (ev.phase === "reason" && ev.fromModule === "context")) states.context = activity
		if (ev.phase === "final" && ev.status === "running") states.model = activity
	}
	if (ev?.isError || ev?.status === "error") {
		const previous = snap.events.at(-2)
		const source = ev.phase !== "final" ? ev.moduleId
			: previous && (previous.isError || previous.status === "error") ? previous.moduleId : "soc-core"
		states[magiRoleFor(source)] = "fault"
	}
	if (model.phase === "error") states.model = "fault"
	if (sandbox === "error") states.tools = "fault"
	return states
}

export function tubeBrightness(state: MagiState, tube: number, time: number, animate: boolean): number {
	switch (state) {
		case "standby": return tube === 0 ? 0.32 : 0
		case "ready": return tube === 0 ? 0.85 : 0
		case "hold": return tube === 1 || tube === 4 ? 0.85 : 0
		case "fault": return tube === 2 || tube === 5 ? 1 : 0
		case "busy": {
			if (!animate) return tube % 2
			const cycle = (time * (0.95 + 0.12 * (tube % 3)) + tube * 0.37) % 1
			return 1 - THREE.MathUtils.smoothstep(cycle, 0.20, 0.34)
		}
	}
}

/** The tube glass and CRT share a clock. Both are unlit surfaces on the instrument. */
export function createMagiIndicator(readout: THREE.Texture) {
	let state: MagiState = "standby"
	const mode = { value: MAGI_STATES.standby.mode as number }
	const time = { value: 0 }
	const motion = { value: true }
	const tint = { value: new THREE.Color(MAGI_STATES.standby.color) }
	const tubes = new Float32Array(6)
	const vertexShader = `
		varying vec2 pane;
		void main() {
			pane = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
		}
	`
	const material = new THREE.ShaderMaterial({
		uniforms: { tint, tubes: { value: tubes } },
		vertexShader,
		fragmentShader: `
			varying vec2 pane;
			uniform vec3 tint;
			uniform float tubes[6];
			void main() {
				// Six glass tubes in separate sockets. Only the filament changes with activity.
				vec2 socket = pane * vec2(3.0, 2.0);
				vec2 local = fract(socket) - 0.5;
				int id = int(min(2.0, floor(socket.x)) + 3.0 * min(1.0, floor(socket.y)));
				vec2 tube = vec2(max(abs(local.x) - 0.33, 0.0) * 2.8, local.y);
				float d = length(tube);
				float aa = clamp(fwidth(d), 0.008, 0.12);
				float glass = 1.0 - smoothstep(0.18-aa, 0.18+aa, d);
				float filament = 1.0 - smoothstep(0.025, 0.125+aa, d);
				float drive = tubes[id];
				vec3 panel = vec3(0.012, 0.015, 0.022);
				float reflection = 1.0 - smoothstep(0.012, 0.044+aa, abs(local.y - 0.095));
				vec3 envelope = vec3(0.024, 0.033, 0.037) + 0.075 * reflection;
				vec3 gas = (tint + vec3(0.24) * filament) * drive * (0.48 + 1.5 * filament);
				vec3 face = mix(panel, envelope + gas, glass);
				// Crimped metal ferrules at either end stay visible when a tube is dark.
				float cap = (1.0 - smoothstep(0.022, 0.032+aa*0.2, abs(abs(local.x) - 0.395)))
					* (1.0 - smoothstep(0.17, 0.20+aa, abs(local.y)));
				vec3 metal = vec3(0.055, 0.060, 0.070) + 0.12 * reflection;
				gl_FragColor = vec4(mix(face, metal, cap), 1.0);
				#include <colorspace_fragment>
			}
		`,
	})
	const screenMaterial = new THREE.ShaderMaterial({
		uniforms: { readout: { value: readout }, mode, time, motion },
		vertexShader,
		fragmentShader: `
			varying vec2 pane;
			uniform sampler2D readout;
			uniform float mode, time;
			uniform bool motion;
			void main() {
				vec3 phosphor = texture2D(readout, pane).rgb;
				if (mode == 2.0 && motion) {
					float sweep = abs(pane.y - fract(1.0 - time * 0.77));
					float band = 1.0 - smoothstep(0.012, 0.105, sweep);
					float refresh = 1.0 - smoothstep(0.025, 0.12, fract(time * 0.91));
					phosphor *= 1.0 - 0.27 * refresh + 0.33 * band;
					phosphor += vec3(0.014, 0.025, 0.019) * band;
					if (pane.x > 0.935 && pane.x < 0.967 && pane.y > 0.075 && pane.y < 0.145 && fract(time) < 0.5) {
						phosphor = vec3(0.6, 0.84, 0.62);
					}
				}
				gl_FragColor = vec4(phosphor, 1.0);
				#include <colorspace_fragment>
			}
		`,
	})
	return {
		material, screenMaterial,
		setState(next: MagiState) {
			state = next
			mode.value = MAGI_STATES[state].mode
			tint.value.setHex(MAGI_STATES[state].color)
			for (let i = 0; i < tubes.length; i++) tubes[i] = tubeBrightness(state, i, time.value, motion.value)
		},
		setTime(seconds: number, animate: boolean) {
			time.value = seconds
			motion.value = animate
			if (state === "busy") {
				for (let i = 0; i < tubes.length; i++) tubes[i] = tubeBrightness(state, i, seconds, animate)
			}
		},
		dispose() {
			material.dispose()
			screenMaterial.dispose()
		},
	}
}

export type MagiIndicator = ReturnType<typeof createMagiIndicator>
