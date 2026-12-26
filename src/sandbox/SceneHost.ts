import type { AgentSimulator, TraceSnapshot } from "../agent/AgentSimulator"
import type { SceneAction, ScenePort, SceneResult, SceneSnapshot } from "../engine/CommandStage"
import type { CommandTerminal, TerminalScreen } from "../ui/terminal"
import rendererUrl from "./sceneFrame.ts?worker&url"

export type SceneFeed = { trace?: TraceSnapshot; screen?: TerminalScreen }
export type SceneRequest = { action: SceneAction; expires: number }
export type SceneNotice = { scene: SceneSnapshot } | { focus: "/" | "`" }

/** The port has no access to the CLI dispatcher, portfolio links or model. */
export class SceneHost implements ScenePort {
	private readonly frame = document.createElement("iframe")
	private readonly channel = new MessageChannel()
	private scene?: SceneSnapshot
	private animation = 0

	constructor(
		container: HTMLElement,
		private readonly agent: AgentSimulator,
		private readonly terminal: CommandTerminal,
	) {
		const { frame } = this
		frame.title = "Interactive control room"
		frame.style.cssText = "display:block;width:100%;height:100%;border:0"
		frame.sandbox.add("allow-scripts")
		frame.referrerPolicy = "no-referrer"
		const nonce = crypto.getRandomValues(new Uint32Array(4)).join("-")
		const src = import.meta.env.DEV ? "/__scene.js" : rendererUrl
		frame.srcdoc = `<!doctype html><meta charset="utf-8">
			<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'">
			<body style="margin:0;overflow:hidden;height:100vh;background:#050608">
			<script nonce="${nonce}" src="${src}"></script>`
		frame.addEventListener("load", () => {
			const params = new URLSearchParams(location.search)
			const view = params.get("view"), scene = params.get("scene")
			// A sandbox without allow-same-origin has a unique opaque origin.
			frame.contentWindow?.postMessage({ view, scene, trace: agent.getSnapshot(), screen: terminal.getScreen() }, "*", [this.channel.port2])
		}, { once: true })
		container.appendChild(frame)
	}

	start(observe: (snap: TraceSnapshot) => void) {
		this.channel.port1.onmessage = ({ data }: MessageEvent<SceneNotice>) => {
			if ("scene" in data) {
				this.receive(data.scene)
				observe(this.agent.getSnapshot())
			} else if (data.focus === "/" || data.focus === "`") this.terminal.focus(data.focus === "/")
		}
		let lastScreen: TerminalScreen | undefined
		const tick = () => {
			this.animation = requestAnimationFrame(tick)
			const trace = this.agent.consumeDirty() || (this.scene && !lastScreen) ? this.agent.getSnapshot() : undefined
			// Cached weights can finish before the iframe submits its first frame.
			if (trace?.gate.armed && !this.scene) this.terminal.setStartup("Opening the room…")
			else if (trace) observe(trace)
			if (!this.scene) return
			const screen = this.terminal.getScreen()
			if (trace || screen !== lastScreen) {
				this.channel.port1.postMessage({ trace, screen: screen !== lastScreen ? screen : undefined } satisfies SceneFeed)
				lastScreen = screen
			}
		}
		tick()
	}

	private receive(scene: SceneSnapshot) {
		if (this.scene && this.scene.location !== scene.location && scene.renderer === "3d") {
			const url = new URL(location.href)
			url.searchParams.set("scene", scene.location)
			url.searchParams.delete("view")
			history.replaceState(history.state, "", url)
		}
		this.scene = scene
		this.terminal.setScene(scene.renderer === "3d" ? scene.location : null)
	}

	getSceneSnapshot(): SceneSnapshot {
		if (!this.scene) throw new Error("The scene is still loading.")
		return this.scene
	}

	async readScene(path?: string) {
		if (!this.scene) return
		const reply = await this.executeScene({ type: "inspect", path })
		if (!reply.ok) throw new Error(reply.text)
		return reply.scene
	}

	executeScene(action: SceneAction): Promise<SceneResult> {
		return new Promise((resolve, reject) => {
			const { port1, port2 } = new MessageChannel()
			const timeout = 8000
			const timer = window.setTimeout(() => {
				port1.close()
				reject(new Error("The scene did not respond. Please retry."))
			}, timeout)
			port1.onmessage = ({ data }: MessageEvent<SceneResult>) => {
				window.clearTimeout(timer)
				port1.close()
				this.receive(data.scene)
				resolve(data)
			}
			this.channel.port1.postMessage({ action, expires: Date.now() + timeout } satisfies SceneRequest, [port2])
		})
	}

	dispose() {
		cancelAnimationFrame(this.animation)
		this.channel.port1.close()
		this.frame.remove()
	}
}
