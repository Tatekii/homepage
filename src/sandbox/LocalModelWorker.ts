import type { TextGenerationPipeline, Tensor } from "@huggingface/transformers"
import { MODEL_ID, MODEL_DTYPE } from "../config/localModel"

let generator: TextGenerationPipeline | null = null
let activeBackend: "webgpu" | "wasm" = "wasm"
let loadingPromise: Promise<void> | null = null

async function detectBackend(): Promise<"webgpu" | "wasm"> {
	try {
		const nav = self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } }
		if (nav.gpu) {
			const adapter = await nav.gpu.requestAdapter()
			if (adapter) return "webgpu"
		}
	} catch {
		// Fall back cleanly to WASM
	}
	return "wasm"
}

interface WorkerRequest {
	type: "load" | "generate"
	id?: string
	systemPrompt?: string
	userPrompt?: string
	maxNewTokens?: number
	completion?: boolean
	choices?: Record<string, number>
}

async function ensureLoaded(): Promise<void> {
	if (generator) return
	if (loadingPromise) return loadingPromise

	loadingPromise = (async () => {
		const { env, pipeline } = await import("@huggingface/transformers")
		env.allowLocalModels = false
		env.useBrowserCache = true

		activeBackend = await detectBackend()
		self.postMessage({
			type: "status",
			phase: "loading",
			backend: activeBackend,
			progress: 2,
			file: `Initializing ${activeBackend.toUpperCase()}…`,
		})

		// Small tokenizer files finish first. Report the progress of the actual model weights.
		let lastPercent = -1
		const onProgress = (info: { status?: string; progress?: number; file?: string }) => {
			if (info.status !== "progress" || !info.file?.endsWith(".onnx") || typeof info.progress !== "number") return
			const progress = Math.round(info.progress)
			if (progress === lastPercent) return
			lastPercent = progress
			self.postMessage({
				type: "status",
				phase: "loading",
				backend: activeBackend,
				progress,
				file: progress === 100 ? "Preparing inference…" : info.file,
			})
		}

		try {
			generator = (await pipeline("text-generation", MODEL_ID, {
				dtype: MODEL_DTYPE,
				device: activeBackend,
				progress_callback: onProgress,
			})) as TextGenerationPipeline
		} catch (firstErr) {
			if (activeBackend === "webgpu") {
				activeBackend = "wasm"
				self.postMessage({
					type: "status",
					phase: "loading",
					backend: activeBackend,
					progress: 5,
					file: "WebGPU unavailable · switching to WASM",
				})
				generator = (await pipeline("text-generation", MODEL_ID, {
					dtype: MODEL_DTYPE,
					device: "wasm",
					progress_callback: onProgress,
				})) as TextGenerationPipeline
			} else {
				throw firstErr
			}
		}

		self.postMessage({
			type: "ready",
			backend: activeBackend,
			modelId: MODEL_ID,
		})
	})().catch((err) => {
		loadingPromise = null
		self.postMessage({
			type: "error",
			message: err instanceof Error ? err.message : String(err),
		})
		throw err
	})

	return loadingPromise
}

// Compare the model's next-token scores only among the tools offered for this turn.
async function choiceProcessor(words: Record<string, number>, pipe: TextGenerationPipeline) {
	const { LogitsProcessorList, LogitsProcessor } = await import("@huggingface/transformers")
	const ids = new Map<number, number>()
	for (const [word, prior] of Object.entries(words)) {
		const before = ids.size
		for (const prefix of ["", " "]) {
			for (const spelling of [word, word[0].toUpperCase() + word.slice(1)]) {
				const tokens = pipe.tokenizer.encode(prefix + spelling, { add_special_tokens: false })
				if (tokens.length === 1) ids.set(tokens[0], prior)
			}
		}
		if (ids.size === before) throw new Error("Invalid tool token: " + word)
	}
	const processors = new LogitsProcessorList()
	processors.push(new class extends LogitsProcessor {
		_call(_input: bigint[][], logits: Tensor) {
			const data = logits.data as Float32Array
			const keep = Array.from(ids, ([id, prior]) => [id, data[id] + prior])
			data.fill(-Infinity)
			for (const [id, score] of keep) data[id] = score
			return logits
		}
	}())
	return processors
}

let inference: Promise<void> = Promise.resolve()
self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
	const msg = event.data
	if (msg.type === "load") {
		try {
			await ensureLoaded()
		} catch {
			// Already posted error message
		}
		return
	}

	if (msg.type === "generate" && msg.id) {
		inference = inference.then(async () => {
			const t0 = performance.now()
			try {
				await ensureLoaded()
				if (!generator) throw new Error("Model failed to initialize")
				const messages = [
					{ role: "system", content: msg.systemPrompt ?? "You are a concise systems runtime note writer. Reply in 1 short sentence." },
					{ role: "user", content: msg.userPrompt ?? "" },
				]
				const output = (await generator(msg.completion ? msg.userPrompt ?? "" : messages, {
					max_new_tokens: msg.maxNewTokens ?? 48,
					do_sample: !!msg.completion,
					return_full_text: false,
					...(msg.completion && { temperature: 0.7, repetition_penalty: 1.15 }),
					...(msg.choices && { logits_processor: await choiceProcessor(msg.choices, generator) }),
				})) as Array<{ generated_text: Array<{ role: string; content: string }> | string }>

				const first = output[0]?.generated_text
				let text = ""
				if (Array.isArray(first)) {
					text = first[first.length - 1]?.content ?? ""
				} else if (typeof first === "string") {
					text = first
				}
				const ms = Math.round(performance.now() - t0)
				self.postMessage({
					type: "generated",
					id: msg.id,
					ok: true,
					text: text.trim(),
					ms,
					backend: activeBackend,
				})
			} catch (err) {
				self.postMessage({
					type: "generated",
					id: msg.id,
					ok: false,
					text: err instanceof Error ? err.message : String(err),
					ms: Math.round(performance.now() - t0),
					backend: activeBackend,
				})
			}
		})
	}
}
