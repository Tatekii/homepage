import type { SkillQuery } from "../agent/skillSelection"
import { MODEL_NAME } from "../config/localModel"
export interface LocalModelStatus {
	phase: "idle" | "loading" | "ready" | "error"
	modelId: string
	backend: "webgpu" | "wasm" | null
	/** In-worker initialization time, including reading weights and creating the session. */
	loadMs?: number
	progress: number
	detail: string
	transfer: { loaded: number; total: number | null } | null
	work: { generated: number; limit: number; unit?: "candidates" } | null
}

/** A share of the measured file or the current token budget, when there is a known scale. */
export function modelMeterFraction({ transfer, work }: LocalModelStatus): number | null {
	const ratio = work ? work.generated / work.limit : transfer?.total ? transfer.loaded / transfer.total : null
	return ratio === null || !Number.isFinite(ratio) ? null : Math.min(1, Math.max(0, ratio))
}

export interface LocalModelGenResult {
	ok: boolean
	text: string
	ms: number
	backend: "webgpu" | "wasm"
	generatedTokens?: number
	evaluatedOptions?: number
	alternatives?: string[]
}

export class LocalModelClient {
	private worker: Worker | null = null
	private readonly onStatus: (s: LocalModelStatus) => void
	private readonly pending = new Map<string, (r: LocalModelGenResult) => void>()
	private watchdog?: number
	private reqSeq = 1

	public status: LocalModelStatus = {
		phase: "idle",
		modelId: MODEL_NAME,
		backend: null,
		progress: 0,
		detail: "Waiting for startup",
		transfer: null,
		work: null,
	}

	constructor(onStatus: (s: LocalModelStatus) => void) {
		this.onStatus = onStatus
	}

	private ensureWorker(): Worker {
		if (this.worker) return this.worker
		const w = new Worker(new URL("./LocalModelWorker.ts", import.meta.url), { type: "module" })
		w.onmessage = (ev: MessageEvent<Record<string, unknown>>) => {
			if (this.worker !== w) return
			const data = ev.data
			if (data.type === "status") {
				this.status = {
					phase: "loading",
					modelId: MODEL_NAME,
					backend: (data.backend as "webgpu" | "wasm") ?? null,
					progress: typeof data.progress === "number" ? data.progress : 0,
					detail: typeof data.file === "string" ? data.file.split("/").pop() ?? data.file : "Loading…",
					transfer: typeof data.loaded === "number" ? { loaded: data.loaded, total: typeof data.total === "number" ? data.total : null } : null,
					work: null,
				}
				this.onStatus({ ...this.status })
			} else if (data.type === "ready") {
				const backend = (data.backend as "webgpu" | "wasm") ?? "wasm"
				this.status = {
					phase: "ready",
					modelId: MODEL_NAME,
					backend,
					loadMs: typeof data.loadMs === "number" ? data.loadMs : undefined,
					progress: 100,
					detail: `Active · ${backend === "webgpu" ? "WebGPU" : "WASM"}`,
					transfer: null,
					work: null,
				}
				this.onStatus({ ...this.status })
			} else if (data.type === "error") {
				this.status = {
					phase: "error",
					modelId: MODEL_NAME,
					backend: null,
					progress: 0,
					detail: typeof data.message === "string" ? data.message.slice(0, 64) : "Load failed",
					transfer: null,
					work: null,
				}
				this.onStatus({ ...this.status })
			} else if (data.type === "inference" && typeof data.id === "string" && this.pending.has(data.id)
				&& typeof data.generated === "number" && typeof data.limit === "number") {
				this.watchInference()
				this.status = { ...this.status, work: { generated: data.generated, limit: data.limit, ...(data.unit === "candidates" && { unit: "candidates" as const }) } }
				this.onStatus(this.status)
			} else if (data.type === "generated" && typeof data.id === "string") {
				const cb = this.pending.get(data.id)
				if (cb) {
					this.pending.delete(data.id)
					if (!this.pending.size) window.clearTimeout(this.watchdog)
					this.status = { ...this.status, work: null }
					this.onStatus(this.status)
					cb({
						ok: Boolean(data.ok),
						text: typeof data.text === "string" ? data.text : "",
						ms: typeof data.ms === "number" ? data.ms : 0,
						backend: (data.backend as "webgpu" | "wasm") ?? "wasm",
						generatedTokens: typeof data.generated === "number" ? data.generated : undefined,
						evaluatedOptions: typeof data.evaluatedOptions === "number" ? data.evaluatedOptions : undefined,
						...(Array.isArray(data.alternatives) && { alternatives: data.alternatives as string[] }),
					})
				}
			}
		}
		w.onerror = (err) => this.workerFailed(err.message || "Worker error")
		this.worker = w
		return w
	}

	// Restart a stalled worker through the existing Retry flow. Slow devices
	// can take as long as needed while batches or tokens are still arriving.
	private watchInference(): void {
		window.clearTimeout(this.watchdog)
		this.watchdog = window.setTimeout(() => this.workerFailed("Local inference stopped responding."), 30000)
	}

	private workerFailed(detail: string): void {
		this.dispose()
		this.status = { ...this.status, phase: "error", backend: null, progress: 0, detail: detail.slice(0, 64), transfer: null, work: null }
		this.onStatus(this.status)
	}

	private post(request: Record<string, unknown>): void {
		try {
			this.ensureWorker().postMessage(request)
		} catch (error) {
			this.workerFailed(error instanceof Error ? error.message : "Could not start the model worker.")
		}
	}

	public load(): void {
		if (this.status.phase === "loading" || this.status.phase === "ready") return
		this.status = {
			phase: "loading",
			modelId: MODEL_NAME,
			backend: null,
			progress: 0,
			detail: "Starting worker…",
			transfer: null,
			work: null,
		}
		this.onStatus({ ...this.status })
		this.post({ type: "load" })
	}

	public isReady(): boolean {
		return this.status.phase === "ready"
	}

	public chooseSkill(query: SkillQuery, choices: readonly string[]): Promise<LocalModelGenResult> {
		if (!this.isReady()) this.load()
		if (this.status.phase === "error") return Promise.resolve({ ok: false, text: this.status.detail, ms: 0, backend: "wasm" })
		return this.request({ type: "select", query, choices })
	}

	private request(message: Record<string, unknown>): Promise<LocalModelGenResult> {
		const id = `gen-${this.reqSeq++}`
		return new Promise(resolve => {
			this.pending.set(id, resolve)
			if (this.isReady()) this.watchInference()
			this.post({ ...message, id })
		})
	}

	public generateNote(systemPrompt: string, userPrompt: string, maxNewTokens = 48, choices?: readonly string[], completion = false): Promise<LocalModelGenResult> {
		if (choices && !this.isReady()) this.load()
		if (this.status.phase === "error") return Promise.resolve({ ok: false, text: this.status.detail, ms: 0, backend: "wasm" })
		if (!choices && !this.isReady()) {
			return Promise.resolve({ ok: false, text: "", ms: 0, backend: "wasm" })
		}
		return this.request({ type: "generate", systemPrompt, userPrompt, maxNewTokens, choices, completion })
	}

	public cancelPending(): void {
		window.clearTimeout(this.watchdog)
		if (!this.pending.size) return
		this.worker?.postMessage({ type: "cancel", ids: [...this.pending.keys()] })
		for (const resolve of this.pending.values()) resolve({ ok: false, text: "Cancelled.", ms: 0, backend: this.status.backend ?? "wasm" })
		this.pending.clear()
		this.status = { ...this.status, work: null }
		this.onStatus(this.status)
	}

	public dispose(): void {
		window.clearTimeout(this.watchdog)
		if (this.worker) {
			this.worker.terminate()
			this.worker = null
		}
		for (const resolve of this.pending.values()) resolve({ ok: false, text: "Model worker stopped.", ms: 0, backend: "wasm" })
		this.pending.clear()
	}
}
