import { MODEL_NAME } from "../config/localModel"
export interface LocalModelStatus {
	phase: "idle" | "loading" | "ready" | "error"
	modelId: string
	backend: "webgpu" | "wasm" | null
	progress: number
	detail: string
}

export interface LocalModelGenResult {
	ok: boolean
	text: string
	ms: number
	backend: "webgpu" | "wasm"
}

export class LocalModelClient {
	private worker: Worker | null = null
	private readonly onStatus: (s: LocalModelStatus) => void
	private readonly pending = new Map<string, (r: LocalModelGenResult) => void>()
	private reqSeq = 1

	public status: LocalModelStatus = {
		phase: "idle",
		modelId: MODEL_NAME,
		backend: null,
		progress: 0,
		detail: "WebGPU / WASM · On-demand",
	}

	constructor(onStatus: (s: LocalModelStatus) => void) {
		this.onStatus = onStatus
	}

	private ensureWorker(): Worker {
		if (this.worker) return this.worker
		const w = new Worker(new URL("./LocalModelWorker.ts", import.meta.url), { type: "module" })
		w.onmessage = (ev: MessageEvent<Record<string, unknown>>) => {
			const data = ev.data
			if (data.type === "status") {
				this.status = {
					phase: "loading",
					modelId: MODEL_NAME,
					backend: (data.backend as "webgpu" | "wasm") ?? null,
					progress: typeof data.progress === "number" ? data.progress : 0,
					detail: typeof data.file === "string" ? data.file.split("/").pop() ?? data.file : "Loading…",
				}
				this.onStatus({ ...this.status })
			} else if (data.type === "ready") {
				const backend = (data.backend as "webgpu" | "wasm") ?? "wasm"
				this.status = {
					phase: "ready",
					modelId: MODEL_NAME,
					backend,
					progress: 100,
					detail: `Active · ${backend === "webgpu" ? "WebGPU" : "WASM"}`,
				}
				this.onStatus({ ...this.status })
			} else if (data.type === "error") {
				this.status = {
					phase: "error",
					modelId: MODEL_NAME,
					backend: null,
					progress: 0,
					detail: typeof data.message === "string" ? data.message.slice(0, 64) : "Load failed",
				}
				this.onStatus({ ...this.status })
			} else if (data.type === "generated" && typeof data.id === "string") {
				const cb = this.pending.get(data.id)
				if (cb) {
					this.pending.delete(data.id)
					cb({
						ok: Boolean(data.ok),
						text: typeof data.text === "string" ? data.text : "",
						ms: typeof data.ms === "number" ? data.ms : 0,
						backend: (data.backend as "webgpu" | "wasm") ?? "wasm",
					})
				}
			}
		}
		w.onerror = (err) => {
			this.dispose()
			this.status = {
				phase: "error",
				modelId: MODEL_NAME,
				backend: null,
				progress: 0,
				detail: (err.message || "Worker error").slice(0, 64),
			}
			this.onStatus({ ...this.status })
		}
		this.worker = w
		return w
	}

	public load(): void {
		if (this.status.phase === "loading" || this.status.phase === "ready") return
		this.status = {
			phase: "loading",
			modelId: MODEL_NAME,
			backend: null,
			progress: 2,
			detail: "Starting worker…",
		}
		this.onStatus({ ...this.status })
		this.ensureWorker().postMessage({ type: "load" })
	}

	public isReady(): boolean {
		return this.status.phase === "ready"
	}

	public generateNote(systemPrompt: string, userPrompt: string, maxNewTokens = 48, choices?: Record<string, number>, completion = false): Promise<LocalModelGenResult> {
		if (choices && !this.isReady()) this.load()
		if (!choices && !this.isReady()) {
			return Promise.resolve({ ok: false, text: "", ms: 0, backend: "wasm" })
		}
		const id = `gen-${this.reqSeq++}`
		return new Promise((resolve) => {
			this.pending.set(id, resolve)
			this.ensureWorker().postMessage({
				type: "generate",
				id,
				systemPrompt,
				userPrompt,
				maxNewTokens, choices, completion,
			})
		})
	}

	public dispose(): void {
		if (this.worker) {
			this.worker.terminate()
			this.worker = null
		}
		for (const resolve of this.pending.values()) resolve({ ok: false, text: "Model worker stopped.", ms: 0, backend: "wasm" })
		this.pending.clear()
	}
}
