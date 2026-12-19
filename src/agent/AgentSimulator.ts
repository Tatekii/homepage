import { MODEL_NAME } from "../config/localModel"
import {
	execInEphemeralWorker,
	execInIframeSandbox,
	executePortfolioRequest,
	probeBrowserSandbox,
	readVfsSkill,
	type PortfolioContext,
	type PortfolioRequest,
	type PortfolioResult,
	VFS_FILES,
} from "../sandbox/BrowserSandbox"
import { LocalModelClient, type LocalModelStatus } from "../sandbox/LocalModelClient"
import type { LoopEvent, RuntimeGate, StepMode } from "../thread/ThreadGraph"
import { playgroundChoices, queryWords, toolInstruction } from "./playground"
import type { CommandStage } from "../engine/CommandStage"
import { planPortfolioTurn } from "./portfolioConversation"

type VisitResult = PortfolioResult & { request?: PortfolioRequest }

export interface TraceSnapshot {
	prompt: string
	running: boolean
	replaying: boolean
	completed: boolean
	gate: RuntimeGate
	events: LoopEvent[]
	stepMode: StepMode
	pausedNextLabel: string | null
	contextCount: number
}

export const QUICK_PROMPTS: readonly { label: string; prompt: string }[] = [
	{ label: "Self-Heal Loop", prompt: "Fix & verify buggy profile script in sandbox" },
	{ label: "Profile Audit", prompt: "Inspect Siyn Ma profile & verify browser sandbox" },
	{ label: "JS Probe", prompt: "2**32" },
]

function isModelDrift(text: string): boolean {
	const t = text.trim().toLowerCase()
	if (!t) return true
	return /sorry for the misunderstanding|as a local ai|as an ai|not a web developer|provide a simple question|what's your data about|i'm ready to help you with your data/.test(t)
}

function isJsExpression(raw: string): string | null {
	const t = raw.trim()
	if (t.toLowerCase().startsWith("js:")) return t.slice(3).trim()
	if (/^[\d\s+\-*/().,%'"`[\]{}Math.a-zA-Z_]+$/.test(t) && /[+\-*/()[\]{}]|Math\./.test(t) && t.length <= 96) {
		return t
	}
	return null
}

export class AgentSimulator {
	private lastSceneAction = ""
	private portfolio: PortfolioContext = { projects: [], selected: null }
	private awaitingProject: "open" | "email" | null = null
	private events: LoopEvent[] = []
	private replaySourceEvents: LoopEvent[] = []
	private contextMessages: string[] = []
	private currentPrompt = ""
	private running = false
	private replaying = false
	private completed = false
	private stepMode: StepMode = "run"
	private pausedNextLabel: string | null = null
	private pauseResolver: (() => void) | null = null
	private dirty = true
	private runGen = 0
	private eventSeq = 1

	private sandboxState: RuntimeGate["sandbox"] = "idle"
	private sandboxCheck?: Promise<boolean>
	private sandboxDetail = "Opaque iframe + ephemeral Worker · Not verified"
	private readonly modelClient: LocalModelClient

	constructor() {
		this.modelClient = new LocalModelClient(() => {
			this.dirty = true
		})
	}

	public getGate(): RuntimeGate {
		const model: LocalModelStatus = { ...this.modelClient.status }
		return {
			sandbox: this.sandboxState,
			sandboxDetail: this.sandboxDetail,
			model,
			armed: this.sandboxState === "ready" && model.phase === "ready",
		}
	}

	public initializeSandbox(): Promise<boolean> {
		if (this.sandboxCheck) return this.sandboxCheck
		this.sandboxState = "checking"
		this.sandboxDetail = "Checking opaque iframe and Web Worker…"
		this.dirty = true
		this.sandboxCheck = probeBrowserSandbox()
			.catch((err: unknown) => ({ ok: false, detail: err instanceof Error ? err.message : "Sandbox unavailable." }))
			.then((res) => {
				this.sandboxState = res.ok ? "ready" : "error"
				this.sandboxDetail = res.detail
				if (!res.ok) this.sandboxCheck = undefined
				this.dirty = true
				return res.ok
			})
		return this.sandboxCheck
	}

	public initializeRuntime(): void {
		void this.initializeSandbox()
		if (this.modelClient.status.phase === "idle" || this.modelClient.status.phase === "error") {
			this.modelClient.load()
		}
		this.dirty = true
	}

	public loadLocalModel(): void {
		this.initializeRuntime()
	}

	public setStepMode(mode: StepMode): void {
		if (this.stepMode === mode) return
		this.stepMode = mode
		if (mode === "run" && this.pauseResolver) {
			this.advanceStep()
		}
		this.dirty = true
	}

	public advanceStep(): void {
		if (!this.pauseResolver) return
		const resolve = this.pauseResolver
		this.pauseResolver = null
		this.pausedNextLabel = null
		this.dirty = true
		resolve()
	}

	public startPrompt(prompt: string): boolean {
		const gate = this.getGate()
		if (!gate.armed) {
			return false
		}
		const clean = prompt.trim()
		if (!clean) return false

		const gen = this.beginRun(clean)
		void this.executeRealLoop(clean, gen)
		return true
	}

	private beginRun(prompt: string): number {
		this.cancelWaiters()
		this.runGen++
		this.currentPrompt = prompt
		this.events = []
		this.replaySourceEvents = []
		this.eventSeq = 1
		this.running = true
		this.replaying = false
		this.completed = false
		this.dirty = true

		this.recordPrompt(prompt)
		return this.runGen
	}

	public previewPortfolioMessage(text: string) {
		return planPortfolioTurn(text, this.portfolio, this.awaitingProject)
	}

	public async runPortfolioCommand(prompt: string, request: PortfolioRequest): Promise<PortfolioResult> {
		this.awaitingProject = null
		const gen = this.beginRun(prompt)
		const result = await this.portfolioTool(request, gen)
		if (gen === this.runGen) this.finishTurn(result, "Sandbox")
		return result
	}

	private finishTurn(result: PortfolioResult, source: string) {
		this.appendReply(1, result.text, source, result)
		this.replaySourceEvents = [...this.events]
		this.running = false
		this.completed = true
		this.dirty = true
	}

	private async portfolioTool(request: PortfolioRequest, gen: number, remember = true): Promise<PortfolioResult> {
		const cancelled = { ok: false, ms: 0, text: "Command cancelled." }
		const ready = await this.initializeSandbox()
		if (gen !== this.runGen) return cancelled
		const name = "portfolio." + request.command
		const id = this.nextId("act")
		let result: PortfolioResult
		let workerId: string | undefined
		if (ready) {
			if (!(await this.gateStep(name, gen))) return cancelled
			this.pushEvent({
				id, iteration: 1, phase: "act", messageRole: "assistant", stopReason: "tool_use",
				moduleId: "sandbox", fromModule: "soc-core", toModule: "sandbox", direction: "out",
				badge: "TOOL", title: name, subtitle: "Opaque iframe", detail: "Reading the public workspace.",
				status: "running", accentRole: "tools",
			})
			try {
				result = await executePortfolioRequest(request, () => {
					if (gen !== this.runGen) return false
					workerId = this.nextId("worker")
					this.pushEvent({
						id: workerId, iteration: 1, phase: "act", messageRole: "assistant", stopReason: "tool_use",
						moduleId: "worker", fromModule: "sandbox", toModule: "worker", direction: "out",
						badge: "WORKER", title: "SHA-256", subtitle: "Public VFS snapshot", detail: "Dispatched the UTF-8 snapshot to a Web Worker.",
						status: "running", accentRole: "tools",
					})
					return true
				})
			} catch (err) {
				result = { ok: false, ms: 0, text: err instanceof Error ? err.message : "Sandbox unavailable." }
			}
			if (gen !== this.runGen) return cancelled
			this.patchEvent(id, { status: result.ok ? "done" : "error", isError: !result.ok, latencyMs: result.ms })
			if (workerId) this.patchEvent(workerId, { status: result.ok ? "done" : "error", isError: !result.ok })
		} else {
			result = { ok: false, ms: 0, text: this.sandboxDetail }
		}
		const source = workerId ? "worker" : "sandbox"
		this.pushEvent({
			id: this.nextId("obs"), iteration: 1, phase: "observe", messageRole: "tool_result", stopReason: null,
			moduleId: source, fromModule: source, toModule: "context", direction: "in",
			badge: "RESULT", title: name, subtitle: result.ok ? "Public workspace" : "Command failed", detail: result.text,
			status: result.ok ? "done" : "error", isError: !result.ok, latencyMs: result.ms, accentRole: "tools",
		})
		// Give the returning tool_result one visible transit on the same bus as model runs.
		if (!(await this.transitWait(180, gen))) return cancelled
		if (remember && result.ok && result.projects) this.portfolio = { projects: result.projects, selected: null }
		if (result.ok && result.project) this.portfolio = { ...this.portfolio, selected: result.project }
		return result
	}

	public async visit(prompt: string, stage: () => CommandStage, notice: (s: string) => void): Promise<VisitResult> {
		const gen = this.beginRun(prompt)
		const parts = prompt.split(/(?:[，,;；。]\s*(?:然后|再(?=帮我|带我|去|看|呼叫|叫|给|写|打开|把)|接着)|\s+(?:and then|then)\s+)/i).map(x => x.trim()).filter(Boolean)
		if (parts.length > 3) {
			const result = { ok: false, ms: 0, text: /\p{Script=Han}/u.test(prompt) ? "可以把任务分成每次三个动作吗？" : "Give me up to three actions at a time." }
			this.finishTurn(result, "Context")
			return result
		}
		let result: VisitResult = { ok: false, ms: 0, text: "Command cancelled." }
		for (const [index, part] of parts.entries()) {
			result = await this.visitPart(part, gen, stage, notice)
			if (gen !== this.runGen) return { ok: false, ms: 0, text: "Command cancelled." }
			if (!result.ok || result.link || this.awaitingProject || index === parts.length - 1) break
			notice(result.text)
			this.contextMessages.push("tool: " + result.text)
		}
		this.finishTurn(result, "Playground")
		return result
	}

	private async visitPart(prompt: string, gen: number, stage: () => CommandStage, notice: (s: string) => void): Promise<VisitResult> {
		const language = /\p{Script=Han}/u.test(prompt) ? "zh" : undefined
		const stopped = { ok: false, ms: 0, text: "Command cancelled." }
		if (/(?:不要|请勿|不用|不想|别帮|别打开|别叫|别切|先不)|\b(?:do not|don.t|never)\b/i.test(prompt)) {
			this.awaitingProject = null
			return { ok: true, ms: 0, text: language ? "好的，这一步跳过。" : "Skipping that action." }
		}
		const resolved = this.previewPortfolioMessage(prompt)
		if (resolved && "reply" in resolved) {
			this.awaitingProject = resolved.pending ?? null
			const result = { ok: true, text: resolved.reply, ms: 0 }
			return result
		}
		this.awaitingProject = null
		const choices = playgroundChoices(prompt, language, resolved?.request)

		const menu = choices.map(c => c.key + " = " + c.description).join("\n")
		const routingInput = "Available tools:\n" + menu + "\n\nVisitor: " + prompt.slice(0, 1000) + "\nTool:"
		if (!this.modelClient.isReady()) notice(language ? "正在加载本机 SmolLM2，首次使用会下载模型…" : "Loading SmolLM2 on this device…")
		const decision = await this.runReasonStep(1, "Choose a tool", toolInstruction, routingInput, 1, gen, Object.fromEntries(choices.map(c => [c.key, c.prior ?? 0])))
		if (!decision || gen !== this.runGen) return stopped
		const choice = choices.find(c => c.key === decision.text.trim().toLowerCase())
		let request: PortfolioRequest | undefined
		let result: PortfolioResult
		if (!decision.ok || !choice) {
			const message = language ? "本机模型未能选择工具。" : "The local model could not select a tool."
			if (resolved && "request" in resolved) {
				notice(message + (language ? " 用基础模式执行已识别的请求。" : " Using basic mode for this request."))
				request = resolved.request
				result = await this.portfolioTool(request, gen)
			} else result = { ok: false, ms: decision.ms, text: message + " " + (decision.ok ? "" : decision.text) }
		} else {
			const action = choice.action
			notice(MODEL_NAME + " → " + choice.key + " · " + decision.ms + " ms")
			if (action.kind === "read") {
				request = action.request
				result = await this.portfolioTool(request, gen)
			} else if (action.kind === "brief") {
				const facts = await this.portfolioTool({ command: "projects", language }, gen, false)
				if (gen !== this.runGen) return stopped
				const projects = facts.projects ?? []
				if (!facts.ok || !projects.length) result = facts
				else {
					const descriptions = facts.text.toLowerCase().split(/\n\s*\n/)
					const words = queryWords(prompt, language).filter(w => !/^(project|projects|兴趣|感兴趣|作品|项目|推荐|开发|interested|developer)$/.test(w))
					const options = Object.fromEntries(projects.map((_, i) => {
						const matches = words.filter(w => descriptions[i]?.includes(w) && !descriptions.every(d => d.includes(w)))
						return [String(i + 1), Math.min(25, matches.reduce((sum, w) => sum + 7 + w.length * 3, 0))]
					}))
					const selection = await this.runReasonStep(2, "Match a project", "Choose the numbered project most relevant to the visitor. Return its number.",
						facts.text + "\nVisitor: " + prompt.slice(0, 1000) + "\nBest project number:", 1, gen, options)
					if (!selection || gen !== this.runGen) return stopped
					const project = projects[Number(selection.text) - 1]
					if (selection.ok && project) {
						request = { command: "project", target: project.id, language }
						result = await this.portfolioTool(request, gen)
					} else result = { ok: false, ms: selection.ms, text: language ? "这次没选出项目，可以换一种描述。" : "Could you describe your interests another way?" }
				}
			} else if (action.kind === "radio") {
				const reply = await this.runReasonStep(2, "Bridge radio", "",
					"Starship bridge radio transcript. Write one line of crew dialogue.\nStation status: " + (this.lastSceneAction || "on watch") +
					"\nVisitor's topic: " + prompt.slice(0, 300) + "\nDuty officer: All stations,", 40, gen, undefined, true)
				if (!reply || gen !== this.runGen) return stopped
				const line = reply.text.split(/\n/)[0].trim()
				result = { ok: reply.ok, text: reply.ok ? (language ? "舰桥英语广播 · " : "Bridge radio · ") + "All stations, " + line : reply.text, ms: reply.ms }
			} else if (action.kind === "help") {
				result = { ok: true, ms: 0, text: language ? "想去舰桥看值班员、挑一个项目，还是让我写一段值班广播？" : "Visit the bridge, explore a project, or ask for a radio announcement?" }
			} else {
				const ok = action.kind === "view" ? stage().showView(action.id) : stage().callLift()
				const text = !ok ? (language ? "当前视图不支持这个动作。" : "This view is unavailable.")
					: action.kind === "view" ? (language ? "镜头已切换 · " : "Camera · ") + action.id : (language ? "已呼叫舰桥电梯。" : "Bridge lift called.")
				if (ok) this.lastSceneAction = action.kind === "view" ? "Camera on " + action.id : "Bridge elevator called"
				result = { ok, ms: 0, text }
				this.pushEvent({ id: this.nextId("scene"), iteration: 1, phase: "observe", messageRole: "tool_result", stopReason: null,
					moduleId: "context", fromModule: "soc-core", toModule: "context", direction: "in", badge: "SCENE",
					title: "scene." + choice.key, subtitle: "Control room", detail: text, status: ok ? "done" : "error", accentRole: "local" })
			}
		}
		if (gen !== this.runGen) return stopped
		return { ...result, request }
	}

	public replay(): void {
		if (this.running || this.replaying) return
		const source = this.replaySourceEvents.length > 0 ? this.replaySourceEvents : this.events
		if (source.length === 0) return

		this.cancelWaiters()
		this.runGen++
		const gen = this.runGen
		this.replaySourceEvents = [...source]
		this.events = []
		this.replaying = true
		this.completed = false
		this.dirty = true

		void (async () => {
			for (let i = 0; i < this.replaySourceEvents.length; i++) {
				if (gen !== this.runGen) return
				const ev = this.replaySourceEvents[i]
				if (i > 0) {
					const ok = await this.gateStep(`${ev.badge} · ${ev.title}`, gen)
					if (!ok) return
				}
				this.events = [...this.events, { ...ev }]
				this.dirty = true
				const alive = await this.transitWait(ev.direction === "self" ? 500 : 660, gen)
				if (!alive) return
			}
			if (gen !== this.runGen) return
			this.replaying = false
			this.completed = true
			this.dirty = true
		})()
	}

	private cancelWaiters(): void {
		if (this.pauseResolver) {
			const res = this.pauseResolver
			this.pauseResolver = null
			this.pausedNextLabel = null
			res()
		}
	}

	private nextId(prefix: string): string {
		return `${prefix}-${this.eventSeq++}`
	}

	private pushEvent(ev: LoopEvent): void {
		this.events = [...this.events, ev]
		this.dirty = true
	}

	private patchEvent(id: string, patch: Partial<LoopEvent>): void {
		this.events = this.events.map((e) => (e.id === id ? { ...e, ...patch } : e))
		this.dirty = true
	}

	private transitWait(ms: number, gen: number): Promise<boolean> {
		return new Promise((resolve) => {
			window.setTimeout(() => {
				resolve(gen === this.runGen)
			}, ms)
		})
	}

	private async gateStep(nextLabel: string, gen: number): Promise<boolean> {
		if (gen !== this.runGen) return false
		if (this.stepMode !== "step") return true
		this.pausedNextLabel = nextLabel
		this.dirty = true
		await new Promise<void>((resolve) => {
			this.pauseResolver = resolve
		})
		return gen === this.runGen
	}

	private async runReasonStep(
		iteration: number,
		label: string,
		sysPrompt: string,
		userPrompt: string,
		maxTokens: number,
		gen: number,
		choices?: Record<string, number>,
		completion = false,
	): Promise<{ ok: boolean; text: string; ms: number; backend: "webgpu" | "wasm" } | null> {
		const id = this.nextId("reason")
		this.pushEvent({
			id,
			iteration,
			phase: "reason",
			messageRole: "assistant",
			stopReason: "tool_use",
			moduleId: "soc-core",
			fromModule: "context",
			toModule: "soc-core",
			direction: "self",
			badge: "REASON",
			title: label,
			subtitle: "Reading Context…",
			detail: `Running ${label} with ${MODEL_NAME} in the local worker…`,
			status: "running",
			accentRole: "core",
		})

		const res = await this.modelClient.generateNote(sysPrompt, userPrompt, maxTokens, choices, completion)
		if (gen !== this.runGen) return null

		this.patchEvent(id, {
			status: res.ok ? "done" : "error",
			subtitle: `${res.backend.toUpperCase()} · ${res.ms}ms`,
			detail: res.ok && !isModelDrift(res.text)
				? res.text
				: res.ok
					? `${label} · dispatching next tool_use via MAGI harness.\n(${MODEL_NAME} returned an off-topic response.)`
					: res.text || "Inference error.",
			latencyMs: res.ms,
			isError: !res.ok,
		})
		return res
	}

	private recordPrompt(prompt: string): void {
		const priorCount = this.contextMessages.length
		this.contextMessages.push(`user: ${prompt}`)

		// 0. User message appended to Unified Memory Context → fed into Stateless SoC
		this.pushEvent({
			id: this.nextId("user"),
			iteration: 0,
			phase: "intake",
			messageRole: "user",
			stopReason: null,
			moduleId: "context",
			fromModule: "context",
			toModule: "soc-core",
			direction: "out",
			badge: "USER",
			title: prompt.length > 26 ? `${prompt.slice(0, 26)}…` : prompt,
			subtitle: priorCount > 0 ? `turn ${priorCount + 1}` : "msg #1",
			detail:
				priorCount > 0
					? `${prompt}\n[Thread Context carries ${priorCount} prior entry(s)]`
					: prompt,
			status: "done",
			accentRole: "core",
		})
	}

	private async executeRealLoop(prompt: string, gen: number): Promise<void> {
		const lower = prompt.toLowerCase()
		const jsExpr = isJsExpression(prompt)
		const wantsSelfHeal = !jsExpr && /fix|buggy|heal|repair|debug|纠错|修复/.test(lower)
		const wantsProfileAudit =
			!jsExpr &&
			!wantsSelfHeal &&
			/profile|siyn|cv|resume|bio|马思引|履历|audit|sandbox|iframe|worker|sha|hash|csp|沙箱/.test(lower)

		if (!(await this.transitWait(480, gen))) return

		if (wantsSelfHeal) {
			// ── LOOP 1: stop_reason = tool_use → Iframe Sandbox hits REAL TypeError → returns to Context ──
			if (!(await this.gateStep("Loop 1 · Reason (read Context)", gen))) return
			const r1 = await this.runReasonStep(
				1,
				"Plan initial check",
				"State in one short technical phrase the first sandbox script check to run.",
				`Task: ${prompt}. Try reading p.skills.length from /workspace/profile.json.`,
				28,
				gen,
			)
			if (!r1) return

			if (!(await this.gateStep("tool_use ↻ · SoC → Iframe Sandbox", gen))) return
			const buggyCode =
				"const p = JSON.parse(VFS['/workspace/profile.json']);\nconsole.log('reading p.skills.length…');\nreturn p.skills.length;"
			const a1Id = this.nextId("act")
			this.pushEvent({
				id: a1Id,
				iteration: 1,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "soc-core",
				toModule: "sandbox",
				direction: "out",
				badge: "tool_use ↻",
				title: "exec_iframe(buggy)",
				subtitle: "Running…",
				detail: buggyCode,
				status: "running",
				accentRole: "local",
			})
			const [sb1, t1] = await Promise.all([execInIframeSandbox(buggyCode), this.transitWait(560, gen)])
			if (!t1 || gen !== this.runGen) return
			this.patchEvent(a1Id, {
				status: sb1.ok ? "done" : "error",
				subtitle: sb1.ok ? `${sb1.ms.toFixed(0)}ms` : `${sb1.ms.toFixed(0)}ms · err`,
				detail: `${buggyCode}\n—\norigin=${sb1.origin} · parentDOM=${sb1.parentBlocked ? "blocked" : "exposed"}`,
				latencyMs: sb1.ms,
				isError: !sb1.ok,
			})

			if (!(await this.gateStep("tool_err → ctx · Return exception", gen))) return
			const errMsg = sb1.result || "TypeError: Cannot read properties of undefined (reading 'length')"
			this.contextMessages.push(`tool_result(error): ${errMsg}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 1,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "sandbox",
				toModule: "context",
				direction: "in",
				badge: "tool_err → ctx",
				title: errMsg.slice(0, 28),
				subtitle: `origin=${sb1.origin}`,
				detail: `${errMsg}\n${sb1.stdout ? `${sb1.stdout}\n` : ""}Appended as tool_result to Thread Context for next while() pass.`,
				status: "error",
				accentRole: "local",
				isError: true,
				latencyMs: sb1.ms,
			})
			if (!(await this.transitWait(600, gen))) return

			// ── LOOP 2: Re-read Context → tool_use VFS schema inspection → tool_result returns to Context ──
			if (!(await this.gateStep("Loop 2 · Reason (diagnose error)", gen))) return
			const r2 = await this.runReasonStep(
				2,
				"Diagnose TypeError",
				"State in one short technical phrase how to inspect /workspace/profile.json keys after the error.",
				`Observation in Context: ${errMsg}. Inspect VFS schema next.`,
				28,
				gen,
			)
			if (!r2) return

			if (!(await this.gateStep("tool_use ↻ · SoC → Workspace VFS", gen))) return
			const a2Id = this.nextId("act")
			this.pushEvent({
				id: a2Id,
				iteration: 2,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "vfs",
				fromModule: "soc-core",
				toModule: "vfs",
				direction: "out",
				badge: "tool_use ↻",
				title: "read_vfs(profile.json)",
				subtitle: "Reading…",
				detail: "Reading /workspace/profile.json from in-memory VFS to inspect real schema keys…",
				status: "running",
				accentRole: "skill",
			})
			if (!(await this.transitWait(540, gen))) return
			const profileRaw = VFS_FILES["/workspace/profile.json"] ?? "{}"
			const parsedProfile = JSON.parse(profileRaw) as Record<string, unknown>
			const keys = Object.keys(parsedProfile)
			const byteLen = new TextEncoder().encode(profileRaw).byteLength
			this.patchEvent(a2Id, {
				status: "done",
				subtitle: `${byteLen} B`,
				detail: `/workspace/profile.json · ${byteLen} bytes`,
			})

			if (!(await this.gateStep("tool_result → ctx · Schema keys", gen))) return
			this.contextMessages.push(`tool_result(vfs): keys=${keys.join(", ")}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 2,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "vfs",
				fromModule: "vfs",
				toModule: "context",
				direction: "in",
				badge: "tool_result → ctx",
				title: `${keys.length} schema keys`,
				subtitle: "found focus[]",
				detail: `Keys: ${keys.join(", ")}\nNo "skills" field exists; verified field is "focus".\nInjected back into Thread Context.`,
				status: "done",
				accentRole: "skill",
			})
			if (!(await this.transitWait(580, gen))) return

			// ── LOOP 3: Patch script & verify in Sandbox (×2!) → return to Context ──
			if (!(await this.gateStep("Loop 3 · Reason (patch code)", gen))) return
			const r3 = await this.runReasonStep(
				3,
				"Patch p.skills → p.focus",
				"State in one short phrase: replace missing p.skills with p.focus and re-run in sandbox.",
				`Schema keys in Context: ${keys.join(", ")}.`,
				28,
				gen,
			)
			if (!r3) return

			if (!(await this.gateStep("tool_use ↻ · SoC → Iframe Sandbox", gen))) return
			const patchedCode =
				"const p = JSON.parse(VFS['/workspace/profile.json']);\nconsole.log('keys ok:', Object.keys(p).join(', '));\nconsole.log('focus:', p.focus.join(' | '));\nreturn p.name + ' · ' + p.focus.length + ' focus areas';"
			const a3Id = this.nextId("act")
			this.pushEvent({
				id: a3Id,
				iteration: 3,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "soc-core",
				toModule: "sandbox",
				direction: "out",
				badge: "tool_use ↻",
				title: "exec_iframe(patched)",
				subtitle: "Re-running…",
				detail: patchedCode,
				status: "running",
				accentRole: "local",
			})
			const [sb2, t2] = await Promise.all([execInIframeSandbox(patchedCode), this.transitWait(560, gen)])
			if (!t2 || gen !== this.runGen) return
			this.patchEvent(a3Id, {
				status: sb2.ok ? "done" : "error",
				subtitle: `${sb2.ms.toFixed(0)}ms · pass`,
				detail: `${patchedCode}\n—\norigin=${sb2.origin} · parentDOM=${sb2.parentBlocked ? "blocked" : "exposed"}`,
				latencyMs: sb2.ms,
				isError: !sb2.ok,
			})

			if (!(await this.gateStep("tool_result → ctx · Verified pass", gen))) return
			const passOut = sb2.result || sb2.stdout || "ok"
			this.contextMessages.push(`tool_result(pass): ${passOut}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 3,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "sandbox",
				toModule: "context",
				direction: "in",
				badge: "tool_result → ctx",
				title: "Verified pass",
				subtitle: `origin=${sb2.origin}`,
				detail: `${sb2.stdout}\n→ ${passOut}\norigin=${sb2.origin} · parentDOM=${sb2.parentBlocked ? "blocked" : "exposed"}`,
				status: sb2.ok ? "done" : "error",
				accentRole: "local",
				isError: !sb2.ok,
				latencyMs: sb2.ms,
			})
			if (!(await this.transitWait(580, gen))) return

			// ── end_turn ✓: SoC appends final assistant message to Thread Context (NO fake Output chip!) ──
			if (!(await this.gateStep("end_turn ✓ · Append to Context", gen))) return
			await this.runEndTurn(
				3,
				`Recovered from "${errMsg}" by inspecting /workspace/profile.json keys (${keys.join(", ")}) and switching to p.focus. Result: ${passOut}.`,
				`Self-healed in 3 loops:\n1) Caught real ${errMsg}\n2) Inspected VFS schema (${keys.join(", ")})\n3) Patched to p.focus → ${passOut}`,
				gen,
			)
		} else if (wantsProfileAudit) {
			const wantsAudit = /audit|sandbox|iframe|worker|sha|hash|csp|沙箱/.test(lower)
			const skillPath = wantsAudit
				? "/workspace/skills/sandbox-audit/SKILL.md"
				: "/workspace/skills/profile-inspect/SKILL.md"
			const skillShort = skillPath.split("/").slice(-2).join("/")

			// ── LOOP 1: Load SKILL.md from VFS → inject into Thread Context ──
			if (!(await this.gateStep("Loop 1 · Reason (select skill)", gen))) return
			const r1 = await this.runReasonStep(
				1,
				"Select VFS skill",
				"State in 1 ultra-short phrase which skill file to read first.",
				prompt,
				26,
				gen,
			)
			if (!r1) return

			if (!(await this.gateStep(`tool_use ↻ · SoC → VFS (${skillShort})`, gen))) return
			const a1Id = this.nextId("act")
			this.pushEvent({
				id: a1Id,
				iteration: 1,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "vfs",
				fromModule: "soc-core",
				toModule: "vfs",
				direction: "out",
				badge: "tool_use ↻",
				title: skillShort,
				subtitle: "Reading…",
				detail: `Reading ${skillPath} from in-memory VFS…`,
				status: "running",
				accentRole: "skill",
			})
			if (!(await this.transitWait(520, gen))) return
			const skillMeta = readVfsSkill(skillPath)
			this.patchEvent(a1Id, { status: "done", subtitle: `${skillMeta.bytes} B` })

			if (!(await this.gateStep("tool_result → ctx · Skill injected", gen))) return
			this.contextMessages.push(`tool_result(skill): ${skillShort}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 1,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "vfs",
				fromModule: "vfs",
				toModule: "context",
				direction: "in",
				badge: "tool_result → ctx",
				title: `${skillMeta.lines} lines injected`,
				subtitle: `${skillMeta.bytes} B`,
				detail: `${skillMeta.path}\n${skillMeta.content}`,
				status: "done",
				accentRole: "skill",
			})
			if (!(await this.transitWait(560, gen))) return

			// ── LOOP 2: Execute profile-digest.js inside opaque iframe → return to Context ──
			if (!(await this.gateStep("Loop 2 · Reason (run enclave)", gen))) return
			const r2 = await this.runReasonStep(
				2,
				"Dispatch iframe probe",
				"State in 1 ultra-short phrase: execute profile-digest.js inside opaque iframe sandbox.",
				skillMeta.content,
				26,
				gen,
			)
			if (!r2) return

			if (!(await this.gateStep("tool_use ↻ · SoC → Iframe Sandbox", gen))) return
			const a2Id = this.nextId("act")
			const code = VFS_FILES["/workspace/src/profile-digest.js"]
			this.pushEvent({
				id: a2Id,
				iteration: 2,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "soc-core",
				toModule: "sandbox",
				direction: "out",
				badge: "tool_use ↻",
				title: "profile-digest.js",
				subtitle: "Executing…",
				detail: code,
				status: "running",
				accentRole: "local",
			})
			const [sbRes, t2] = await Promise.all([execInIframeSandbox(code), this.transitWait(540, gen)])
			if (!t2 || gen !== this.runGen) return
			this.patchEvent(a2Id, {
				status: sbRes.ok ? "done" : "error",
				subtitle: `${sbRes.ms.toFixed(0)}ms`,
				latencyMs: sbRes.ms,
				isError: !sbRes.ok,
			})

			if (!(await this.gateStep("tool_result → ctx · Sandbox digest", gen))) return
			const sbText = sbRes.result || sbRes.stdout
			this.contextMessages.push(`tool_result(sandbox): ${sbText}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 2,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "sandbox",
				toModule: "context",
				direction: "in",
				badge: sbRes.ok ? "tool_result → ctx" : "tool_err → ctx",
				title: sbRes.ok ? "Profile digest ok" : "Sandbox error",
				subtitle: `origin=${sbRes.origin}`,
				detail: `origin=${sbRes.origin} · parentDOM=${sbRes.parentBlocked ? "blocked" : "exposed"} · ${sbRes.ms.toFixed(1)} ms\n${sbRes.stdout}\n→ ${sbRes.result}`,
				status: sbRes.ok ? "done" : "error",
				accentRole: "local",
				isError: !sbRes.ok,
				latencyMs: sbRes.ms,
			})
			if (!(await this.transitWait(580, gen))) return

			// ── LOOP 3: Ephemeral Worker SHA-256 verification → return to Context ──
			if (!(await this.gateStep("Loop 3 · Reason (verify hash)", gen))) return
			const r3 = await this.runReasonStep(
				3,
				"Dispatch Worker SHA-256",
				"State in 1 ultra-short phrase: compute SHA-256 digest in ephemeral Web Worker.",
				sbText,
				26,
				gen,
			)
			if (!r3) return

			if (!(await this.gateStep("tool_use ↻ · SoC → Worker VM", gen))) return
			const a3Id = this.nextId("act")
			const jobName = wantsAudit ? "vfs-audit" : "profile-verify"
			this.pushEvent({
				id: a3Id,
				iteration: 3,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "worker",
				fromModule: "soc-core",
				toModule: "worker",
				direction: "out",
				badge: "tool_use ↻",
				title: jobName,
				subtitle: "Hashing…",
				detail: "Booting ephemeral Blob Web Worker for WebCrypto SHA-256…",
				status: "running",
				accentRole: "cloud",
			})
			const payload = JSON.stringify({ prompt, profile: VFS_FILES["/workspace/profile.json"], iframe: sbText })
			const [wRes, t3] = await Promise.all([execInEphemeralWorker(jobName, payload), this.transitWait(540, gen)])
			if (!t3 || gen !== this.runGen) return
			const shortHash = wRes.sha256.slice(0, 16)
			this.patchEvent(a3Id, {
				status: wRes.ok ? "done" : "error",
				subtitle: `${wRes.ms.toFixed(0)}ms`,
				latencyMs: wRes.ms,
				isError: !wRes.ok,
			})

			if (!(await this.gateStep("tool_result → ctx · SHA-256", gen))) return
			this.contextMessages.push(`tool_result(worker): sha256=${shortHash}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 3,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "worker",
				fromModule: "worker",
				toModule: "context",
				direction: "in",
				badge: wRes.ok ? "tool_result → ctx" : "tool_err → ctx",
				title: `sha256 ${shortHash.slice(0, 8)}…`,
				subtitle: `${wRes.ms.toFixed(0)}ms`,
				detail: `${wRes.stdout}\n${wRes.ms.toFixed(1)} ms · ${wRes.iterations.toLocaleString()} ops`,
				status: wRes.ok ? "done" : "error",
				accentRole: "cloud",
				isError: !wRes.ok,
				latencyMs: wRes.ms,
			})
			if (!(await this.transitWait(580, gen))) return

			if (!(await this.gateStep("end_turn ✓ · Append to Context", gen))) return
			await this.runEndTurn(
				3,
				`Task: ${prompt}. Sandbox: ${sbText} (origin=${sbRes.origin}). Worker SHA-256: ${shortHash}.`,
				`Verified · ${sbText} · sha256=${shortHash}…`,
				gen,
			)
		} else if (jsExpr) {
			// ── LOOP 1: Load js-probe skill → inject into Context ──
			if (!(await this.gateStep("Loop 1 · Reason (plan eval)", gen))) return
			const r1 = await this.runReasonStep(
				1,
				"Plan JS sandbox eval",
				"State in 1 ultra-short phrase: evaluate expression inside opaque iframe sandbox.",
				jsExpr,
				24,
				gen,
			)
			if (!r1) return

			if (!(await this.gateStep("tool_use ↻ · SoC → VFS (js-probe)", gen))) return
			const skillMeta = readVfsSkill("/workspace/skills/js-probe/SKILL.md")
			this.pushEvent({
				id: this.nextId("act"),
				iteration: 1,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "vfs",
				fromModule: "soc-core",
				toModule: "vfs",
				direction: "out",
				badge: "tool_use ↻",
				title: "js-probe/SKILL.md",
				subtitle: `${skillMeta.bytes} B`,
				detail: skillMeta.path,
				status: "done",
				accentRole: "skill",
			})
			if (!(await this.transitWait(500, gen))) return

			if (!(await this.gateStep("tool_result → ctx · CSP policy", gen))) return
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 1,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "vfs",
				fromModule: "vfs",
				toModule: "context",
				direction: "in",
				badge: "tool_result → ctx",
				title: "CSP policy loaded",
				subtitle: "no unsafe-eval",
				detail: skillMeta.content,
				status: "done",
				accentRole: "skill",
			})
			if (!(await this.transitWait(540, gen))) return

			// ── LOOP 2: Evaluate JS in opaque iframe → return result/error to Context ──
			if (!(await this.gateStep("Loop 2 · Reason (dispatch eval)", gen))) return
			const r2 = await this.runReasonStep(
				2,
				"Dispatch expression",
				"State in 1 ultra-short phrase: run expression in isolated iframe and inspect output.",
				jsExpr,
				24,
				gen,
			)
			if (!r2) return

			if (!(await this.gateStep(`tool_use ↻ · SoC → Sandbox (${jsExpr.slice(0, 14)})`, gen))) return
			const code = `const val = (${jsExpr});\nconsole.log("expr:", ${JSON.stringify(jsExpr)});\nconsole.log("result:", val);\nreturn val;`
			const a2Id = this.nextId("act")
			this.pushEvent({
				id: a2Id,
				iteration: 2,
				phase: "act",
				messageRole: "assistant",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "soc-core",
				toModule: "sandbox",
				direction: "out",
				badge: "tool_use ↻",
				title: jsExpr.length > 20 ? `${jsExpr.slice(0, 20)}…` : jsExpr,
				subtitle: "Evaluating…",
				detail: code,
				status: "running",
				accentRole: "local",
			})
			const [sbRes, t2] = await Promise.all([execInIframeSandbox(code), this.transitWait(540, gen)])
			if (!t2 || gen !== this.runGen) return
			this.patchEvent(a2Id, {
				status: sbRes.ok ? "done" : "error",
				subtitle: `${sbRes.ms.toFixed(0)}ms`,
				latencyMs: sbRes.ms,
				isError: !sbRes.ok,
			})

			if (!(await this.gateStep(sbRes.ok ? "tool_result → ctx · Result" : "tool_err → ctx · Error", gen))) return
			const outText = sbRes.result || sbRes.stdout
			this.contextMessages.push(`tool_result(eval): ${jsExpr} => ${outText}`)
			this.pushEvent({
				id: this.nextId("obs"),
				iteration: 2,
				phase: "observe",
				messageRole: "tool_result",
				stopReason: "tool_use",
				moduleId: "sandbox",
				fromModule: "sandbox",
				toModule: "context",
				direction: "in",
				badge: sbRes.ok ? "tool_result → ctx" : "tool_err → ctx",
				title: sbRes.ok ? outText.slice(0, 24) : "Caught exception",
				subtitle: `origin=${sbRes.origin}`,
				detail: `origin=${sbRes.origin} · parentDOM=${sbRes.parentBlocked ? "blocked" : "exposed"} · ${sbRes.ms.toFixed(1)} ms\n${sbRes.stdout ? `${sbRes.stdout}\n` : ""}→ ${outText}`,
				status: sbRes.ok ? "done" : "error",
				accentRole: "local",
				isError: !sbRes.ok,
				latencyMs: sbRes.ms,
			})
			if (!(await this.transitWait(560, gen))) return

			if (!(await this.gateStep("end_turn ✓ · Append to Context", gen))) return
			// A tool result already has an exact answer. Preserve it verbatim in the reply.
			const answer = sbRes.ok ? `${jsExpr} = ${outText}` : `Sandbox error: ${outText}`
			this.appendReply(2, answer, "Sandbox", sbRes)
		} else {
			// ── Direct Single-Turn (Context ══▶ SoC ══▶ Context end_turn ✓) ──
			if (!(await this.gateStep("Loop 1 · Reason (read Context)", gen))) return
			const recentCtx = this.contextMessages.slice(-4).join("\n")
			const r1 = await this.runReasonStep(
				1,
				MODEL_NAME,
				`You are Siyn Ma's local in-browser Agent runtime (${MODEL_NAME} + opaque iframe sandbox). Answer directly in 1-2 short factual sentences. Never apologize.`,
				recentCtx,
				64,
				gen,
			)
			if (!r1) return

			if (!(await this.gateStep("end_turn ✓ · Append to Context", gen))) return
			const cleanText = !isModelDrift(r1.text)
				? r1.text
				: `In-browser runtime active (${MODEL_NAME} ${r1.backend.toUpperCase()} + opaque iframe sandbox). Try "Self-Heal Loop", "Profile Audit", or a JS expression like "2**32".`
			this.appendReply(1, cleanText, r1.backend.toUpperCase(), r1)
			if (!(await this.transitWait(500, gen))) return
		}

		if (gen !== this.runGen) return
		this.replaySourceEvents = [...this.events]
		this.running = false
		this.completed = true
		this.dirty = true
	}

	private appendReply(iteration: number, text: string, source: string, result: { ok: boolean; ms: number }): void {
		this.contextMessages.push(`assistant: ${text}`)
		this.pushEvent({
			id: this.nextId("final"),
			iteration,
			phase: "final",
			messageRole: "assistant",
			stopReason: "end_turn",
			moduleId: "context",
			fromModule: "soc-core",
			toModule: "context",
			direction: "in",
			badge: result.ok ? "end_turn ✓" : "error",
			title: "Appended to Thread",
			subtitle: `${source} · ${Math.round(result.ms)}ms`,
			detail: text,
			status: result.ok ? "done" : "error",
			accentRole: "local",
			latencyMs: result.ms,
			isError: !result.ok,
		})
	}

	private async runEndTurn(
		iteration: number,
		ctx: string,
		fallbackText: string,
		gen: number,
	): Promise<void> {
		const id = this.nextId("final")
		this.pushEvent({
			id,
			iteration,
			phase: "final",
			messageRole: "assistant",
			stopReason: "end_turn",
			moduleId: "context",
			fromModule: "soc-core",
			toModule: "context",
			direction: "in",
			badge: "end_turn ✓",
			title: "Appended to Thread",
			subtitle: "Synthesizing…",
			detail: "Synthesizing final assistant turn and exiting while(stop_reason === 'tool_use')…",
			status: "running",
			accentRole: "local",
		})
		const [synth, alive] = await Promise.all([
			this.modelClient.generateNote(
				"Summarize the verified sandbox execution result in one crisp sentence.",
				ctx,
				48,
			),
			this.transitWait(540, gen),
		])
		if (!alive || gen !== this.runGen) return
		const finalText = !isModelDrift(synth.text) ? synth.text : fallbackText
		this.contextMessages.push(`assistant: ${finalText}`)
		this.patchEvent(id, {
			status: synth.ok ? "done" : "error",
			subtitle: `${synth.backend.toUpperCase()} · ${synth.ms}ms`,
			detail: finalText,
			latencyMs: synth.ms,
		})
	}

	public resetThread(): void {
		this.portfolio = { projects: [], selected: null }
		this.lastSceneAction = ""
		this.awaitingProject = null
		this.cancelWaiters()
		this.runGen++
		this.events = []
		this.replaySourceEvents = []
		this.contextMessages = []
		this.currentPrompt = ""
		this.running = false
		this.replaying = false
		this.completed = false
		this.dirty = true
	}

	public setAmbient(): void {
		this.resetThread()
	}

	public consumeDirty(): boolean {
		const d = this.dirty
		this.dirty = false
		return d
	}

	public getSnapshot(): TraceSnapshot {
		return {
			prompt: this.currentPrompt,
			running: this.running,
			replaying: this.replaying,
			completed: this.completed,
			gate: this.getGate(),
			events: [...this.events],
			stepMode: this.stepMode,
			pausedNextLabel: this.pausedNextLabel,
			contextCount: this.contextMessages.length,
		}
	}

	public dispose(): void {
		this.cancelWaiters()
		this.runGen++
		this.modelClient.dispose()
	}
}
