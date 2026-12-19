import type { AgentSimulator, TraceSnapshot } from "./agent/AgentSimulator"
import { PORTFOLIO_TARGETS } from "./config/identity"
import { MODEL_NAME } from "./config/localModel"
import type { CommandStage } from "./engine/CommandStage"
import { isPortfolioActionAllowed, type PortfolioRequest } from "./sandbox/BrowserSandbox"
import type { CommandTerminal } from "./ui/terminal"

const help = [
	"可以直接问「看看你做过的项目」，接着说「打开第二个」或「我想给你写邮件聊聊这个项目」。",
	"",
	"whoami / experience / projects / contact",
	"open <id>                 Open a project, GitHub, LinkedIn or blog",
	"mail [subject | body]     Compose a draft addressed to Siyn",
	"intro <project>           Draft a developer introduction about that project",
	"scan / trace / status     Verify the sandbox and inspect its work",
	"view <name> / lift        Move the camera or call the bridge lift",
	"init / run <prompt>       Load the local model and run a task",
	"cancel / clear            Cancel a task or clear the terminal",
].join("\n")

function readCommand(raw: string) {
	const line = raw.trim()
	const [, word, args] = /^(\S+)(?:\s+([\s\S]*))?$/.exec(line)!
	return { word: word.toLowerCase(), args: (args ?? "").trim() }
}

export class Commands {
	private pendingPrompt: string | null = null
	private watchingModel = false
	private modelRun = false
	private loadingProgress = -1
	private activeTool: { tab: Window | null } | null = null

	constructor(
		private readonly terminal: CommandTerminal,
		private readonly agent: AgentSimulator,
		private readonly stage: () => CommandStage,
	) {}

	execute(raw: string) {
		if (!raw.trim()) return
		const { word, args } = readCommand(raw)
		const language = /\p{Script=Han}/u.test(raw) ? "zh" as const : undefined
		switch (word) {
			case "help": case "帮助": case "?": this.terminal.write(help); return
			case "clear": case "清屏": this.terminal.clear(); return
			case "cancel": case "取消": case "重新开始":
				this.pendingPrompt = null
				this.watchingModel = this.modelRun = false
				this.agent.resetThread()
				this.releaseTool()
				this.terminal.suggest()
				this.terminal.write(language ? "已开始新的对话。" : "Command session reset.")
				return
			case "whoami": case "about": case "profile": case "关于": case "你是谁": case "介绍一下你自己":
				if (args) break
				void this.tool(raw, { command: "profile", language }); return
			case "experience": case "经历": void this.tool(raw, { command: "experience", language }); return
			case "projects": case "项目": void this.tool(raw, { command: "projects", language }); return
			case "contact": case "联系方式": case "怎么联系你": void this.tool(raw, { command: "contact", language }); return
			case "scan": case "扫描": void this.tool(raw, { command: "scan" }); return
			case "open":
				if (["email", "mail", "邮箱"].includes(args.toLowerCase())) {
					void this.tool(raw, { command: "email" })
				} else if (Object.hasOwn(PORTFOLIO_TARGETS, args.toLowerCase())) {
					void this.tool(raw, { command: "open", target: args.toLowerCase() })
				} else break
				return
			case "mail": case "email": case "邮件": {
				// Keep the explicit subject | body form literal. Spoken references use the same planner as Chinese.
				if (word === "email" && args && !args.includes("|") && this.converse(raw)) return
				const split = args.indexOf("|")
				const subject = (split < 0 ? args : args.slice(0, split)).trim()
				const body = split < 0 ? "" : args.slice(split + 1).trim()
				void this.tool(raw, { command: "email", subject, body, language })
				return
			}
			case "intro": {
				const project = args.toLowerCase()
				if (!project) { this.terminal.write("intro <project> · try intro jiratata"); return }
				void this.tool(raw, { command: "email", project })
				return
			}
			case "status": {
				const { sandbox, sandboxDetail, model } = this.agent.getGate()
				this.terminal.write(`Sandbox · ${sandbox}\n${sandboxDetail}\n${model.modelId} · ${model.phase} · ${model.detail}`)
				return
			}
			case "trace": {
				const { events } = this.agent.getSnapshot()
				this.terminal.write(events.length ? events.map(e =>
					[e.fromModule + " → " + e.toModule, e.title, e.latencyMs === undefined ? "" : e.latencyMs + " ms"]
						.filter(Boolean).join("  ")).join("\n") : "No commands recorded yet. Try scan.")
				return
			}
			case "view": case "视角": {
				const name = args.toLowerCase()
				const id = name === "bridge" ? "bridge-deck" : name === "vice" ? "vice-bay" : name
				if (id === "reset") { this.stage().resetCamera(); return }
				if (!id || !this.stage().showView(id)) {
					this.terminal.write("3D views · hall / bridge / magi / vice / lift / gallery / layout / crew / reset")
				} else this.terminal.write("Camera · " + id)
				return
			}
			case "lift": case "叫电梯":
				this.terminal.write(this.stage().callLift() ? "Bridge lift · call requested" : "The lift requires the 3D scene.")
				return
			case "init": case "run": {
				if (word === "run" && !args) { this.terminal.write("run <prompt>"); return }
				if (this.activeTool || this.modelRun || this.pendingPrompt) { this.terminal.write("A command is in progress."); return }
				if (this.agent.getGate().armed) {
					if (word === "run") this.startModelRun(args)
					else this.terminal.write(MODEL_NAME + " is ready.")
				} else {
					this.pendingPrompt = word === "run" ? args : null
					this.watchingModel = true
					this.loadingProgress = -1
					this.terminal.write("Loading " + MODEL_NAME + " on this device…")
					this.agent.initializeRuntime()
				}
				return
			}
		}
		if (!this.converse(raw)) this.terminal.write(language
			? "你想了解我的项目、工作经历，还是联系方式？"
			: "What would you like to know about my projects, experience or contact details?")
	}

	private converse(raw: string): boolean {
		const turn = this.agent.planPortfolioMessage(raw)
		if (!turn) return false
		if ("request" in turn) {
			void this.tool(raw, turn.request)
		} else {
			this.terminal.write(turn.reply)
		}
		return true
	}

	private async tool(raw: string, request: PortfolioRequest) {
		if (this.activeTool || this.modelRun) {
			this.terminal.write(request.language === "zh" ? "上一句还在处理，请等回复后再说一次。" : "A command is in progress. Please try again after the reply.")
			return
		}
		const run: { tab: Window | null } = { tab: null }
		this.activeTool = run
		try {
			// Reserve the user's tab synchronously. Only a matching sandbox reply can navigate it.
			if (request.command === "open") {
				try {
					run.tab = window.open("about:blank", "_blank")
					if (run.tab) run.tab.opener = null
				} catch { /* The terminal will offer the verified link. */ }
			}
			const result = await this.agent.runPortfolioCommand(raw, request)
			if (this.activeTool !== run) return
			this.terminal.write(result.text)
			if (result.ok) {
				const zh = request.language === "zh"
				if (result.projects && result.projects.length >= 2) {
					this.terminal.suggest(zh ? "可以接着说「打开第二个」" : "Try “open the second one”")
				} else if (result.project && request.command !== "email") {
					this.terminal.suggest(zh ? "可以说「我想给你写邮件聊聊这个项目」" : "Try “email you about this project”")
				} else if (request.command === "email") {
					this.terminal.suggest(zh ? "还有什么想了解的？" : "What else would you like to know?")
				}
			}
			if (!result.ok || !result.link || !isPortfolioActionAllowed(request, result.link.href)) return

			const { href, label } = result.link
			if (request.command === "open" && run.tab && !run.tab.closed) {
				try {
					run.tab.location.replace(href)
					run.tab = null
					return
				} catch { /* The link below works when the browser disallows tab navigation. */ }
			} else if (request.command === "email") {
				// The installed mail handler owns the draft. The link also supplies a fresh user gesture.
				try { window.location.assign(href) } catch { /* Let the visitor use the link. */ }
			}
			this.terminal.link(label, href)
		} catch (error) {
			if (this.activeTool === run) this.terminal.write(error instanceof Error ? error.message : "Command failed.")
		} finally {
			if (this.activeTool === run) {
				this.releaseTool()
				if (this.watchingModel) this.observe(this.agent.getSnapshot())
			}
		}
	}

	private releaseTool() {
		this.activeTool?.tab?.close()
		this.activeTool = null
	}

	private startModelRun(prompt: string) {
		this.modelRun = this.agent.startPrompt(prompt)
		this.terminal.write(this.modelRun ? MODEL_NAME + " · running locally…" : "Runtime unavailable. Check status.")
	}

	observe(snap: TraceSnapshot) {
		if (this.watchingModel) {
			const { gate } = snap
			if (gate.sandbox === "error" || gate.model.phase === "error") {
				this.watchingModel = false
				this.pendingPrompt = null
				this.terminal.write(gate.sandbox === "error" ? gate.sandboxDetail : gate.model.detail)
			} else if (gate.armed && !this.activeTool) {
				this.watchingModel = false
				const prompt = this.pendingPrompt
				this.pendingPrompt = null
				if (prompt) { this.startModelRun(prompt); return }
				this.terminal.write(MODEL_NAME + " is ready.")
			} else if (gate.model.phase === "loading") {
				const quarter = Math.floor(gate.model.progress / 25)
				if (quarter > 0 && quarter > this.loadingProgress) this.terminal.write(`${MODEL_NAME} · ${gate.model.progress}%`)
				this.loadingProgress = quarter
			}
		}
		if (this.modelRun && !snap.running) {
			this.modelRun = false
			this.terminal.write(snap.events.at(-1)?.detail || "Run ended.")
		}
	}

	dispose() {
		this.releaseTool()
	}
}
