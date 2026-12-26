import type { TraceSnapshot } from "../agent/AgentSimulator"
import type { CommandStage, StageCallbacks } from "../engine/CommandStage"
import { Magi3DScene } from "../engine/Magi3DScene"
import { SequenceStage } from "../engine/SequenceStage"
import type { TerminalScreen } from "../ui/terminal"
import type { SceneFeed, SceneNotice, SceneRequest } from "./SceneHost"

type Start = { trace: TraceSnapshot; screen: TerminalScreen; view: string | null; scene: string | null }

function connect(event: MessageEvent<Start>) {
	if (event.source !== window.parent || !event.ports[0]) return
	window.removeEventListener("message", connect)
	const port = event.ports[0]
	const container = document.body
	if (event.data.scene) container.dataset.scene = event.data.scene
	if (event.data.view) container.dataset.view = event.data.view
	let { trace, screen } = event.data
	let dirty = true
	const simulator = {
		consumeDirty() { const changed = dirty; dirty = false; return changed },
		getSnapshot: () => trace,
	}
	let stage: CommandStage
	let previous: TraceSnapshot | undefined
	const publish = () => port.postMessage({ scene: stage.getSceneSnapshot() } satisfies SceneNotice)
	const callbacks: StageCallbacks = {
		readTerminal: () => screen,
		onTraceUpdate(snap) {
			// Lift phase changes reuse the current trace, independent of agent activity.
			if (snap === previous) publish()
			previous = snap
		},
		onContextLost() {
			stage.dispose()
			start(true)
		},
	}
	function start(software = false) {
		container.replaceChildren()
		try {
			stage = software ? new SequenceStage(container, simulator, callbacks) : new Magi3DScene(container, simulator, callbacks)
			stage.start()
		} catch (err) {
			console.error("Unable to initialize the command room", err)
			if (software) throw err
			stage?.dispose()
			return start(true)
		}
		publish()
	}
	port.onmessage = ({ data, ports }: MessageEvent<SceneFeed | SceneRequest>) => {
		if ("action" in data) {
			if (Date.now() > data.expires) return
			try {
				ports[0].postMessage(stage.executeScene(data.action))
			} catch (error) {
				ports[0].postMessage({ ok: false, text: String(error), scene: stage.getSceneSnapshot() })
			}
			ports[0].close()
			return
		}
		if (data.trace) {
			trace = data.trace
			dirty = true
		}
		if (data.screen) screen = data.screen
	}
	window.addEventListener("keydown", event => {
		if (event.isComposing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
		if (event.key === "/" || event.key === "`") {
			event.preventDefault()
			port.postMessage({ focus: event.key } satisfies SceneNotice)
		}
	})
	start()
}

window.addEventListener("message", connect)
