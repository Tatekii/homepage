import { AgentSimulator } from "./agent/AgentSimulator"
import { Commands } from "./commands"
import { SceneHost } from "./sandbox/SceneHost"
import { CommandTerminal } from "./ui/terminal"

function bootstrap() {
	const viewport = document.querySelector<HTMLElement>("#stage")!
	const terminalRoot = document.querySelector<HTMLElement>("#terminal")!
	const agent = new AgentSimulator()
	agent.initializeRuntime()
	const terminal = new CommandTerminal(terminalRoot, line => commands.execute(line), () => agent.initializeRuntime())
	const initial = new URLSearchParams(location.search).get("scene")
	if (initial === "control" || initial === "resonant") terminal.setScene(initial)
	const scene = new SceneHost(viewport, agent, terminal)
	const commands = new Commands(terminal, agent, () => scene)
	scene.start(snap => commands.observe(snap))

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
		scene.dispose()
		agent.dispose()
	}
	if (import.meta.hot) {
		import.meta.hot.dispose(dispose)
		import.meta.hot.accept(() => window.location.reload())
	}
}

bootstrap()
