import type { AgentSimulator, TraceSnapshot } from "./agent/AgentSimulator"
import { MODEL_DTYPE, MODEL_ID, MODEL_LOADING_MESSAGE } from "./config/localModel"
import type { CommandStage, SceneAction } from "./engine/CommandStage"
import { isPortfolioActionAllowed, type PortfolioRequest, type PortfolioResult } from "./sandbox/BrowserSandbox"
import { modelMeterFraction, type LocalModelStatus } from "./sandbox/LocalModelClient"
import type { CommandTerminal } from "./ui/terminal"

function modelDescription(model: LocalModelStatus): string {
	return [MODEL_ID, MODEL_DTYPE, model.backend?.toUpperCase()].filter(Boolean).join(" · ")
}

const help = [
	"Try “show me your projects”, then “open the second one”.",
	"",
	"/whoami /experience /projects /contact   Read Siyn’s portfolio",
	"/open <id>             Open a listed destination",
	"/mail [subject | body]  Prepare an email to Siyn",
	"/intro <project>       Draft an email about a listed project",
	"/scan /trace /status   Inspect the sandbox, calls or runtime",
	"/view <name> /lift     Change the camera or call the lift",
	"/run <prompt>          Ask the agent",
	"/cancel /clear         Start over or clear the screen",
].join("\n")

const helpChinese = [
	"可以问「看看你做过的项目」，接着说「打开第二个」或「我想给你写邮件聊聊这个项目」。",
	"",
	"/whoami /experience /projects /contact  查看介绍、经历、项目或联系方式",
	"/open <id>              打开目录中的链接",
	"/mail [主题 | 正文]      起草邮件",
	"/intro <项目>            起草关于该项目的邮件",
	"/scan /trace /status    检查沙箱、工具调用或运行状态",
	"/view <机位> /lift       切换镜头或呼叫舰桥电梯",
	"/run <任务>              向助手提问",
	"/cancel /clear          重新开始或清屏",
].join("\n")

export class Commands {
	private activeTurn: symbol | null = null

	constructor(
		private readonly terminal: CommandTerminal,
		private readonly agent: AgentSimulator,
		private readonly stage: () => CommandStage,
	) {}

	execute(raw: string) {
		const line = raw.trim()
		if (!line || !this.agent.getGate().armed) return

		const explicit = line.startsWith("/")
		if (!explicit && !["?", "cancel", "clear"].includes(line.toLowerCase())) {
			// Plain "run <prompt>" is a shortcut to the same agent as any other sentence.
			void this.turn(line.replace(/^run\s+/i, ""))
			return
		}
		const invocation = explicit ? line.slice(1) : line
		const command = /^(\S*)\s*([\s\S]*)$/.exec(invocation)!
		const name = command[1].toLowerCase()
		const args = command[2].trim()
		if (name !== "run" || !args) {
			this.agent.dismissPendingChoice()
			this.terminal.dismissChoices()
		}
		switch (name) {
			case "help": case "?": this.terminal.write(args === "zh" ? helpChinese : help); return
			case "clear": this.terminal.clear(); return
			case "cancel":
				this.activeTurn = null
				this.agent.resetThread()
				this.terminal.suggest()
				this.terminal.write("Command session reset.")
				return
			case "whoami": case "about": case "profile": void this.turn(line, { command: "profile" }); return
			case "experience": case "projects": case "contact": case "scan":
				void this.turn(line, { command: name }); return
			case "open":
				if (!args) { this.terminal.write("/open <id>"); return }
				void this.turn(line, { command: "open", target: args.toLowerCase() }); return
			case "mail": case "email": {
				const split = args.indexOf("|")
				const subject = (split < 0 ? args : args.slice(0, split)).trim()
				const body = split < 0 ? "" : args.slice(split + 1).trim()
				void this.turn(line, { command: "email", subject, body }); return
			}
			case "intro":
				if (!args) { this.terminal.write("/intro <project> · try /intro jiratata"); return }
				void this.turn(line, { command: "email", project: args.toLowerCase() }); return
			case "status": {
				const { gate, contextCount, events } = this.agent.getSnapshot()
				const receipt = events.filter(e => e.phase === "observe").at(-1)
				const lines = [modelDescription(gate.model), "Sandbox self-test · " + gate.sandboxDetail, `Context · ${contextCount} messages`]
				if (receipt) lines.push(["Last observation", receipt.title, receipt.status,
					receipt.latencyMs === undefined ? "" : receipt.latencyMs.toFixed(1) + " ms"].filter(Boolean).join(" · "))
				this.terminal.write(lines.join("\n"))
				return
			}
			case "trace": {
				const calls = this.agent.getSnapshot().events.filter(e => e.phase === "act" || e.phase === "observe")
				this.terminal.write(calls.length ? calls.map(e =>
					[e.fromModule + " → " + e.toModule, e.title, e.status, e.latencyMs === undefined ? "" : e.latencyMs.toFixed(1) + " ms"]
						.filter(Boolean).join("  ")).join("\n") : "No tool calls recorded yet.")
				return
			}
			case "view": {
				const name = args.toLowerCase()
				const id = name === "bridge" ? "bridge-deck" : name === "vice" ? "vice-bay" : name
				if (!id) {
					this.terminal.write("3D views · hall / bridge / magi / vice / lift / gallery / layout / crew / reset")
				} else void this.turn(line, { scene: [{ type: "view", id }] })
				return
			}
			case "lift":
				void this.turn(line, { scene: [{ type: "view", id: "lift" }, { type: "lift" }] })
				return
			case "init":
				this.terminal.write(modelDescription(this.agent.getGate().model))
				return
			case "run":
				if (args) void this.turn(args)
				else this.terminal.write("/run <prompt>")
				return
		}
		this.terminal.write("Unknown command. Try /help.")
	}

	private async turn(prompt: string, direct?: PortfolioRequest | { scene: readonly SceneAction[] }) {
		if (this.activeTurn) {
			this.terminal.write(/\p{Script=Han}/u.test(prompt) ? "上一句还在处理，请等回复后再说一次。" : "A command is in progress. Please try again after the reply.")
			return
		}
		const turn = Symbol()
		this.activeTurn = turn
		try {
			let result: PortfolioResult & { request?: PortfolioRequest }
			if (!direct) {
				result = await this.agent.visit(prompt, this.stage, (message, kind) => {
					if (this.activeTurn === turn) this.terminal.write(message, kind)
				})
			} else if ("scene" in direct) {
				result = await this.agent.runSceneCommand(prompt, direct.scene, this.stage())
			} else {
				result = { ...await this.agent.runPortfolioCommand(prompt, direct), request: direct }
			}
			if (this.activeTurn !== turn) return
			if (result.ok && result.projects?.length) this.terminal.writeProjects(result.text, result.projects)
			else this.terminal.write(result.text, !result.ok ? "error" : result.choices?.length ? "question" : "reply")
			if (result.choices?.length) this.terminal.choose(result.choices, index => this.execute(String(index + 1)))
			const request = result.request
			if (!result.ok || !request) return

			const zh = request.language === "zh"
			if (result.projects && result.projects.length >= 2) {
				this.terminal.suggest(zh ? "可以接着说「打开第二个」" : "Try “open the second”")
			} else if (result.project && request.command !== "email") {
				this.terminal.suggest(zh ? "试试「写邮件聊这个项目」" : "Try “email you about it”")
			} else if (request.command === "email") {
				this.terminal.suggest(zh ? "还有什么想了解的？" : "Ask another question…")
			}

			if (!result.link || !isPortfolioActionAllowed(request, result.link.href)) return
			const { href, label } = result.link
			// Secure new tabs can return null even when opened. Keep a fresh user gesture available.
			this.terminal.link(label, href)
			try {
				if (request.command === "open") window.open(href, "_blank", "noopener,noreferrer")
				else if (request.command === "email") window.location.assign(href)
			} catch { /* The verified link remains available in the transcript. */ }
		} catch (error) {
			if (this.activeTurn === turn) this.terminal.write(error instanceof Error ? error.message : "Command failed.", "error")
		} finally {
			if (this.activeTurn === turn) this.activeTurn = null
		}
	}

	observe(snap: TraceSnapshot) {
		const { armed, sandbox, sandboxDetail, probe, model } = snap.gate
		if (!armed) {
			const failed = sandbox === "error" || model.phase === "error"
			const loadingModel = model.phase !== "ready"
			const message = model.phase === "error" ? "SmolLM2 could not load. " + model.detail
				: sandbox === "error" ? sandboxDetail
				: loadingModel ? MODEL_LOADING_MESSAGE : "Checking the browser sandbox…"
			this.terminal.setStartup(message, failed)
			const activity = model.phase === "error" ? "Model load failed" : sandbox === "error" ? "Sandbox probe failed"
				: loadingModel ? model.detail : probe === "worker" ? "Worker dispatch" : "Iframe isolation"
			this.terminal.setSignal(failed ? "error" : "boot", activity)
			this.terminal.setMeter(failed ? null : modelMeterFraction(model))
			return
		}
		this.terminal.setStartup(null)
		this.terminal.setMeter(modelMeterFraction(model))
		const operation = snap.events.filter(e => e.phase === "reason" || e.phase === "act" || e.phase === "observe").at(-1)
		if (snap.completed && snap.events.at(-1)?.isError) {
			this.terminal.setSignal("error", operation?.isError ? operation.title + " failed" : "Agent turn failed")
		} else if (model.work) {
			this.terminal.setSignal("running", model.work.unit === "candidates" ? "Scoring candidates" : "Decoding tokens")
		} else if (snap.replaying) {
			this.terminal.setSignal("running", "Replay · " + (operation?.title ?? "context"))
		} else if (snap.running) {
			this.terminal.setSignal("running", operation?.title ?? "Reading context")
		} else {
			const finished = snap.completed ? snap.events.at(-1) : undefined
			const elapsed = finished?.latencyMs
			const label = finished && elapsed !== undefined ? "Turn · " + finished.title + " · " + elapsed.toFixed(1) + " ms"
				: [model.modelId, model.backend?.toUpperCase()].filter(Boolean).join(" · ")
			this.terminal.setSignal("ready", label)
		}
	}

	dispose() {
		this.activeTurn = null
	}
}
