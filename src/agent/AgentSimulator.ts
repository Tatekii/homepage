import { planEdit } from "./scenePlan"
import { MODEL_NAME } from "../config/localModel"
import {
	execInIframeSandbox,
	executePortfolioRequest,
	probeBrowserSandbox,
	readVfsSkill,
	type PortfolioContext,
	type PortfolioRequest,
	type PortfolioResult,
} from "../sandbox/BrowserSandbox"
import { LocalModelClient, type LocalModelStatus } from "../sandbox/LocalModelClient"
import type { LoopEvent, ModuleSlotId, RuntimeGate, StepMode } from "../thread/ThreadGraph"
import { nextPlaygroundAction, type Operation, type Option } from "./playground"
import type { ScenePort, SceneAction, SceneSnapshot } from "../engine/CommandStage"

type VisitResult = PortfolioResult & { request?: PortfolioRequest }

interface PendingChoice {
	prompt: string
	remaining: string[]
	options: Option[]
}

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

const cancelled: VisitResult = { ok: false, text: "Command cancelled.", ms: 0 }

function sceneToolName(action: SceneAction) {
	return "scene." + (action.type === "edit" ? action.edit.op : action.type)
}

function describeScene({ location, renderer, view, lift, projection, lighting, crew }: SceneSnapshot): string {
	const assignments = crew.map(({ group, task }) => group + "=" + task).join(", ")
	return `Room ${location} (${renderer}). Camera=${view}, elevator=${lift}, projection=${projection}, lights=${lighting}. Crew: ${assignments}.`
}

export class AgentSimulator {
	private lastObject?: string
	private pendingChoice: PendingChoice | null = null
	private portfolio: PortfolioContext = { projects: [], selected: null }
	private events: LoopEvent[] = []
	private replaySourceEvents: LoopEvent[] = []
	private contextMessages: string[] = []
	private currentPrompt = ""
	private turnStartedAt = 0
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
	private probe: RuntimeGate["probe"] = null
	private sandboxProbe: RuntimeGate["sandboxProbe"] = null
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
			probe: this.probe,
			sandboxProbe: this.sandboxProbe,
			sandboxDetail: this.sandboxDetail,
			model,
			armed: this.sandboxState === "ready" && model.phase === "ready",
		}
	}

	public initializeSandbox(): Promise<boolean> {
		if (this.sandboxCheck) return this.sandboxCheck
		this.sandboxState = "checking"
		this.sandboxProbe = null
		this.probe = "iframe"
		this.sandboxDetail = "Checking iframe isolation…"
		this.dirty = true
		this.sandboxCheck = probeBrowserSandbox(() => {
			this.probe = "worker"
			this.sandboxDetail = "Checking worker dispatch…"
			this.dirty = true
		})
			.then(res => {
				if (res.ok) this.sandboxProbe = { iframeMs: res.iframeMs, workerMs: res.workerMs }
				return res
			})
			.catch((err: unknown) => ({ ok: false, detail: err instanceof Error ? err.message : "Sandbox unavailable." }))
			.then(res => {
				this.sandboxState = res.ok ? "ready" : "error"
				this.probe = null
				this.sandboxDetail = res.detail
				if (!res.ok) this.sandboxCheck = undefined
				this.dirty = true
				return res.ok
			})
		return this.sandboxCheck
	}

	public initializeRuntime(): void {
		this.loadLocalModel()
		void this.initializeSandbox()
	}

	public loadLocalModel(): void {
		this.modelClient.load()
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

	private beginRun(prompt: string): number {
		this.turnStartedAt = performance.now()
		this.pendingChoice = null
		this.cancelWaiters()
		this.runGen++
		this.currentPrompt = prompt
		this.events = []
		this.replaySourceEvents = []
		this.running = true
		this.replaying = false
		this.completed = false
		this.dirty = true

		this.recordPrompt(prompt)
		return this.runGen
	}

	public async runPortfolioCommand(prompt: string, request: PortfolioRequest): Promise<PortfolioResult> {
		const gen = this.beginRun(prompt)
		if (!(await this.gateStep("portfolio." + request.command, gen))) return cancelled
		const result = await this.portfolioTool(request, gen)
		if (gen === this.runGen) this.finishTurn(result, "Sandbox")
		return result
	}

	public async runSceneCommand(prompt: string, actions: readonly SceneAction[], stage: ScenePort): Promise<PortfolioResult> {
		const gen = this.beginRun(prompt)
		let result: PortfolioResult = { ok: false, ms: 0, text: "No scene action supplied." }
		for (const [index, action] of actions.entries()) {
			if (!(await this.gateStep("scene." + action.type, gen))) return cancelled
			result = await this.playgroundTool({ kind: "scene", action }, stage, prompt, gen, index + 1)
			if (gen !== this.runGen) return cancelled
			if (!result.ok) break
		}
		this.finishTurn(result, "Control room", actions.length)
		return result
	}

	private finishTurn(result: PortfolioResult, source: string, iteration = 1) {
		this.appendReply(iteration, source, result)
		this.replaySourceEvents = [...this.events]
		this.running = false
		this.completed = true
		this.dirty = true
	}

	private async portfolioTool(request: PortfolioRequest, gen: number, iteration = 1): Promise<PortfolioResult> {
		const ready = await this.initializeSandbox()
		if (gen !== this.runGen) return cancelled
		const name = "portfolio." + request.command
		const id = this.nextId("act")
		let result: PortfolioResult
		let workerId: string | undefined
		if (ready) {
			this.pushEvent({
				id, iteration, phase: "act", messageRole: "assistant", stopReason: "tool_use",
				moduleId: "sandbox", fromModule: "soc-core", toModule: "sandbox", direction: "out",
				badge: "TOOL", title: name, subtitle: "Opaque iframe", detail: "Reading the public workspace.",
				status: "running", accentRole: "tools",
			})
			try {
				result = await executePortfolioRequest(request, iframeMs => {
					if (gen !== this.runGen) return false
					this.patchEvent(id, { status: "done", latencyMs: iframeMs })
					workerId = this.nextId("worker")
					this.pushEvent({
						id: workerId, iteration, phase: "act", messageRole: "assistant", stopReason: "tool_use",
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
			this.patchEvent(workerId ?? id, { status: result.ok ? "done" : "error", isError: !result.ok,
				latencyMs: workerId ? result.workerMs : result.ms })
		} else {
			result = { ok: false, ms: 0, text: this.sandboxDetail }
		}
		const source = workerId ? "worker" : "sandbox"
		this.pushEvent({
			id: this.nextId("obs"), iteration, phase: "observe", messageRole: "tool_result", stopReason: null,
			moduleId: source, fromModule: source, toModule: "context", direction: "in",
			badge: "RESULT", title: name, subtitle: result.ok ? "Public workspace" : "Command failed", detail: result.text,
			status: result.ok ? "done" : "error", isError: !result.ok, latencyMs: result.ms, accentRole: "tools",
		})
		if (result.ok && request.command !== "scan") this.lastObject = undefined
		if (result.ok && result.projects) this.portfolio = { projects: result.projects, selected: null }
		if (result.ok && result.project) this.portfolio = { ...this.portfolio, selected: result.project }
		return result
	}

	public async visit(input: string, stage: () => ScenePort, notice: (update: string | VisitResult) => void): Promise<VisitResult> {
		const pending = this.pendingChoice
		const gen = this.beginRun(input)
		// Only a choice from the displayed question resumes it. A different
		// prompt starts a fresh turn so an old question cannot trap the visitor.
		const picked = pending?.options.find((option, i) => input === String(i + 1) || input === option.title)
		const parts = picked && pending ? [pending.prompt, ...pending.remaining]
			: input.split(/(?:[;；\n。！？!?]+|\.\s+|[,，]?\s*(?:然后|\b(?:and\s+)?then\b)\s*)/iu).map(part => part.trim()).filter(Boolean)
		if (!parts.length) parts.push(input)
		if (parts.length > 5) {
			const limit = { ok: false, ms: 0, text: /\p{Script=Han}/u.test(input) ? "每轮最多处理五项。你想先从哪一项开始？" : "Which five items would you like to start with?" }
			this.finishTurn(limit, "Playground")
			return limit
		}

		let result: VisitResult = cancelled
		let iteration = 0
		try {
			const skill = readVfsSkill("/workspace/skills/control-room/SKILL.md")
			this.pushEvent({ id: this.nextId("skill"), iteration, phase: "observe", messageRole: "tool_result", stopReason: null,
				moduleId: "vfs", fromModule: "vfs", toModule: "context", direction: "in", badge: "SKILL", title: "control-room/SKILL.md",
				subtitle: skill.bytes + " B", detail: skill.path, status: "done", accentRole: "skill" })
			for (const [index, prompt] of parts.entries()) {
				iteration = index + 1
				const zh = /\p{Script=Han}/u.test(prompt)
				const infer = async (label: string, options: Option[], request = prompt) => {
					if (!(await this.gateStep(label, gen))) return { text: "" }
					const query = { request, zh, examples: options.map(option => option.examples) }
					const choices = options.map(option => option.id)
					const reply = await this.trackInference(iteration, label, gen,
						() => this.modelClient.chooseSkill(query, choices), choices.length)
					if (!reply) return { text: "" }
					if (!reply.ok) throw new Error(reply.text || "Local inference failed.")
					return reply
				}
				const chosen = index === 0 ? picked?.id : undefined
				const decode = async (label: string, prefix: string, tokens: string[]) => {
					if (!(await this.gateStep(label, gen))) return "none"
					const reply = await this.runReasonStep(iteration, label, "", prefix, 1, gen, tokens, true)
					if (!reply) return "none"
					if (!reply.ok) throw new Error(reply.text)
					return reply.text.trim().toLowerCase()
				}
				const path = prompt.match(/\b[a-z][a-z0-9-]*(?:\/\d+)+\b/i)?.[0] ?? (this.lastObject?.includes("/") ? this.lastObject : undefined)
				const live = chosen ? stage().getSceneSnapshot() : await stage().readScene(path)
				if (gen !== this.runGen) return cancelled
				const edit = !chosen && live?.nodes && await planEdit(prompt, live.nodes, this.lastObject, decode, async (text, samples) => {
					const options = Object.entries(samples).map(([id, pair]) => ({ id, title: id, examples: pair[Number(zh)].split(" / ") }))
					return (await infer("Reading scene objects", options, text)).text
				})
				if (gen !== this.runGen) return cancelled
				const call: Operation = edit && edit !== "keep" ? { kind: "scene", action: { type: "edit", edit } }
					: await nextPlaygroundAction(skill.content, this.portfolio, prompt, infer,
						edit === "keep" ? "keep" : chosen, index === 0 ? pending?.options : undefined, live?.location)
				if (gen !== this.runGen) return cancelled
				if (call.kind === "clarify") {
					this.pendingChoice = { prompt, remaining: parts.slice(index + 1), options: call.options }
					result = { ok: true, ms: 0, text: call.text, choices: call.options.map(option => option.title) }
					break
				}
				if (call.kind === "reply") {
					result = { ok: true, ms: 0, text: call.text }
				} else {
					const name = call.kind === "scene" ? sceneToolName(call.action) : call.kind === "read" ? "portfolio." + call.request.command : call.kind
					if (!(await this.gateStep(name, gen))) return cancelled
					notice("↳ " + name)
					if (call.kind === "read") {
						const request = { ...call.request, language: zh ? "zh" as const : undefined }
						result = { ...await this.portfolioTool(request, gen, iteration), request }
					} else {
						result = await this.playgroundTool(call, stage(), prompt, gen, iteration)
					}
				}
				if (gen !== this.runGen) return cancelled
				if (!result.ok || index === parts.length - 1) break
				notice(result)
			}
		} catch (err) {
			if (gen !== this.runGen) return cancelled
			result = { ok: false, ms: 0, text: err instanceof Error ? err.message : "The local planner could not complete this turn." }
		}
		if (gen !== this.runGen) return cancelled
		this.finishTurn(result, "Playground", iteration)
		return result
	}

	private async playgroundTool(call: Exclude<Operation, {kind: "read"}>, stage: ScenePort, prompt: string, gen: number, iteration: number): Promise<PortfolioResult> {
		if (call.kind === "scene") {
			const start = performance.now()
			return this.traceTool("scene", sceneToolName(call.action), JSON.stringify(call.action), iteration, gen, async () => {
				const previousLocation = stage.getSceneSnapshot().location
				const { ok, text, scene } = await stage.executeScene(call.action)
				if (ok && gen === this.runGen && scene.location !== previousLocation) this.lastObject = undefined
				if (ok && gen === this.runGen && call.action.type === "edit") {
					const edit = call.action.edit
					if ("id" in edit) this.lastObject = edit.id
					if (edit.op === "remove" || (edit.op === "undo" && !scene.nodes?.some(node => node.id === this.lastObject))) this.lastObject = undefined
				}
				return { ok, text, ms: performance.now() - start }
			})
		}
		if (call.kind === "radio") {
			const scene = stage.getSceneSnapshot()
			const channel = scene.location === "control" ? "Bureau intercom" : scene.location === "resonant" ? "Field radio" : "Bridge radio"
			const reply = await this.runReasonStep(iteration, channel, "",
				"One short line of fictional duty officer dialogue.\n" + describeScene(scene) +
				"\nVisitor: " + prompt.slice(0, 700) + "\nDuty officer: All stations,", 40, gen, undefined, true)
			if (!reply) return cancelled
			return { ...reply, text: reply.ok ? channel + " · All stations, " + reply.text.split("\n")[0].trim() : reply.text }
		}
		const runInSandbox = (name: string, program: string, input?: unknown) => this.traceTool("sandbox", name, name, iteration, gen, async () => {
			const reply = await execInIframeSandbox(program, 2400, input)
			return { ok: reply.ok && reply.parentBlocked && reply.origin === "null", text: reply.result, ms: reply.ms }
		})
		if (call.kind === "repair") {
			const readField = (field: string) => runInSandbox("profile.readField", 'const p = JSON.parse(VFS["/workspace/profile.json"]); return p[input].length;', field)
			const first = await readField("skills")
			if (gen !== this.runGen || first.ok) return first
			const fields = await runInSandbox("profile.fields", 'return Object.keys(JSON.parse(VFS["/workspace/profile.json"]));')
			if (gen !== this.runGen || !fields.ok) return fields
			const keys: string[] = JSON.parse(fields.text)
			const choice = await this.runReasonStep(iteration, "Select public profile field", "Return the field name for technical specialties.", fields.text, 1, gen, keys)
			if (!choice || gen !== this.runGen) return cancelled
			const field = choice.text.trim()
			if (!choice.ok || !keys.includes(field)) return { ok: false, ms: choice.ms, text: "Could not select a valid profile field." }
			const verified = await readField(field)
			return { ...verified, text: verified.ok ? "Profile sample · skills failed. Verified " + field + ".length = " + verified.text : verified.text }
		}
		if (call.kind === "calculate") {
			const valid = (s: string) => s.length <= 120 && /^[\s\d.()+*/%\-]+$/.test(s) && /\d/.test(s) && !/\/\*|\/\//.test(s)
			const fragments = prompt.match(/[\d.()+*/%\-][\s\d.()+*/%\-]*/g)?.filter(part => /\d/.test(part))
			const numeric = fragments?.length === 1 ? fragments[0].trim() : ""
			let expression = /\d\s*[-+*/%]/.test(numeric) ? numeric : prompt.trim()
			if (!valid(expression)) {
				const response = await this.runReasonStep(iteration, "Read arithmetic expression", "Return only the numeric expression, using numbers, arithmetic operators and parentheses.", prompt, 38, gen)
				if (!response || gen !== this.runGen) return cancelled
				if (!response.ok) return response
				expression = response.text.trim()
			}
			if (!valid(expression)) return { ok: false, text: "Give me a numeric expression, for example (18 + 6) * 3.", ms: 0 }
			const value = await runInSandbox("sandbox.calculate",
				"const value = (" + expression + "); if (!Number.isFinite(value)) throw new Error('The result is not finite.'); return value;")
			return { ...value, text: value.ok ? expression + " = " + value.text : value.text }
		}
		return { ok: false, text: "Unknown tool.", ms: 0 }
	}

	private async traceTool(moduleId: ModuleSlotId, title: string, detail: string, iteration: number, gen: number, execute: () => Promise<PortfolioResult>): Promise<PortfolioResult> {
		const id = this.nextId("tool")
		this.pushEvent({ id, iteration, phase: "act", messageRole: "assistant", stopReason: "tool_use",
			moduleId, fromModule: "soc-core", toModule: moduleId, direction: "out", badge: "TOOL", title,
			subtitle: moduleId, detail, status: "running", accentRole: "tools" })
		let result: PortfolioResult
		try { result = await execute() }
		catch (error) { result = { ok: false, ms: 0, text: error instanceof Error ? error.message : "Tool failed." } }
		if (gen !== this.runGen) return cancelled
		const status = result.ok ? "done" : "error"
		this.patchEvent(id, { status, isError: !result.ok, latencyMs: result.ms })
		this.pushEvent({ id: this.nextId("result"), iteration, phase: "observe", messageRole: "tool_result", stopReason: null,
			moduleId, fromModule: moduleId, toModule: "context", direction: "in", badge: "RESULT", title,
			subtitle: moduleId, detail: result.text, status, isError: !result.ok, latencyMs: result.ms, accentRole: "tools" })
		return result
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
		choices?: readonly string[],
		completion = false,
	) {
		return this.trackInference(iteration, label, gen, () => this.modelClient.generateNote(sysPrompt, userPrompt, maxTokens, choices, completion))
	}

	private async trackInference(iteration: number, label: string, gen: number,
		execute: () => ReturnType<LocalModelClient["generateNote"]>, optionCount?: number) {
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

		const res = await execute()
		if (gen !== this.runGen) return null

		this.patchEvent(id, {
			status: res.ok ? "done" : "error",
			subtitle: `${res.backend.toUpperCase()} · ${res.ms}ms`,
			detail: res.ok ? (optionCount ? res.text || "No confident selection." : "Generation complete.") : res.text || "Inference error.",
			latencyMs: res.ms,
			generatedTokens: res.generatedTokens,
			evaluatedOptions: res.evaluatedOptions,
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

	private appendReply(iteration: number, source: string, result: PortfolioResult): void {
		const turnMs = performance.now() - this.turnStartedAt
		const current = this.events.slice(this.events.map(e => e.phase).lastIndexOf("intake"))
		const receipt = current.filter(e => e.phase === "observe" && e.badge === "RESULT" && Boolean(e.isError) === !result.ok).at(-1)
		const operation = receipt?.title ?? (result.ok ? "Local reply" : "Request failed")
		const outcome = result.projects ? operation + " · " + result.projects.length + " projects" : operation
		this.contextMessages.push(`assistant: ${result.text}`)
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
			title: result.choices?.length ? "Awaiting selection · " + result.choices.length + " choices"
				: outcome,
			subtitle: `${source} · ${Math.round(turnMs)} ms`,
			detail: result.text,
			status: result.ok ? "done" : "error",
			accentRole: "local",
			latencyMs: turnMs,
			isError: !result.ok,
		})
	}

	public cancelTurn(): void {
		if (this.running && this.contextMessages.at(-1)?.startsWith("user: ")) this.contextMessages.pop()
		this.pendingChoice = null
		this.modelClient.cancelPending()
		this.cancelWaiters()
		this.runGen++
		this.events = []
		this.replaySourceEvents = []
		this.eventSeq = 1
		this.currentPrompt = ""
		this.running = false
		this.replaying = false
		this.completed = false
		this.dirty = true
	}

	public resetThread(): void {
		this.cancelTurn()
		this.lastObject = undefined
		this.portfolio = { projects: [], selected: null }
		this.contextMessages = []
	}

	public dismissPendingChoice(): void {
		this.pendingChoice = null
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
