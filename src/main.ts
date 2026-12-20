import { AgentSimulator } from "./agent/AgentSimulator"
import { Commands } from "./commands"
import type { CommandStage, StageCallbacks } from "./engine/CommandStage"
import { Magi3DScene } from "./engine/Magi3DScene"
import { SequenceStage } from "./engine/SequenceStage"
import { CommandTerminal } from "./ui/terminal"

function bootstrap() {
	const viewport = document.querySelector<HTMLElement>("#stage")!
	const terminalRoot = document.querySelector<HTMLElement>("#terminal")!
	const agent = new AgentSimulator()
	agent.loadLocalModel()
	let stage: CommandStage
	const terminal = new CommandTerminal(terminalRoot, line => commands.execute(line), () => agent.initializeRuntime())
	const commands = new Commands(terminal, agent, () => stage)
	const callbacks: StageCallbacks = {
		readTerminal: () => terminal.getScreen(),
		onTraceUpdate: snap => commands.observe(snap),
		onContextLost() {
			stage.dispose()
			viewport.replaceChildren()
			stage = new SequenceStage(viewport, agent, callbacks)
			stage.start()
		},
	}
	try {
		stage = new Magi3DScene(viewport, agent, callbacks)
	} catch {
		viewport.replaceChildren()
		stage = new SequenceStage(viewport, agent, callbacks)
	}

	void agent.initializeSandbox()
	stage.start()

	function focusTerminal(event: KeyboardEvent) {
		if (event.isComposing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
			(event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable=true]"))) return
		if (event.key === "/" || event.key === "`") {
			if (terminal.focus(event.key === "/")) event.preventDefault()
		}
	}
	window.addEventListener("keydown", focusTerminal)
	const dispose = () => {
		window.removeEventListener("keydown", focusTerminal)
		commands.dispose()
		terminal.dispose()
		stage.dispose()
		agent.dispose()
	}
	if (import.meta.hot) {
		import.meta.hot.dispose(dispose)
		import.meta.hot.accept(() => window.location.reload())
	}
}

bootstrap()
