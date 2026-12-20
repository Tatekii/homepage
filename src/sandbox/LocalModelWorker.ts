import type { TextGenerationPipeline, Tensor } from "@huggingface/transformers"
import { selectSkill, type SkillQuery } from "../agent/skillSelection"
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
	type: "load" | "generate" | "select" | "cancel"
	ids?: string[]
	query?: SkillQuery
	id?: string
	systemPrompt?: string
	userPrompt?: string
	maxNewTokens?: number
	completion?: boolean
	choices?: readonly string[]
}

async function ensureLoaded(): Promise<void> {
	if (generator) return
	if (loadingPromise) return loadingPromise

	loadingPromise = (async () => {
		const started = performance.now()
		const { env, pipeline } = await import("@huggingface/transformers")
		env.allowLocalModels = false
		env.useBrowserCache = true

		activeBackend = await detectBackend()
		self.postMessage({
			type: "status",
			phase: "loading",
			backend: activeBackend,
			file: `Initializing ${activeBackend.toUpperCase()}…`,
		})

		// Report bytes for the weights, whether read from cache or from the network.
		let loaded = 0
		let total: number | null = null
		let lastPercent = -1
		let lastReport = 0
		const onProgress = (info: { status: string; loaded?: number; total?: number; file?: string }) => {
			if (!info.file?.endsWith(".onnx")) return
			if (info.status === "done") {
				self.postMessage({ type: "status", backend: activeBackend, file: "Preparing inference engine", progress: loaded ? 100 : 0, loaded, total: loaded || null })
				return
			}
			if (info.status !== "progress" || typeof info.loaded !== "number") return
			loaded = info.loaded
			// With unknown Content-Length the library grows its buffer per chunk.
			// In that case loaded === total even before the file finishes.
			if (info.total && info.total > loaded) total = info.total
			if (total && loaded > total) total = null
			const progress = total ? Math.floor(100 * loaded / total) : 0
			if (progress === lastPercent && performance.now() - lastReport < 150) return
			lastPercent = progress
			lastReport = performance.now()
			self.postMessage({
				type: "status",
				backend: activeBackend,
				progress,
				loaded, total, file: info.file,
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
				loaded = 0
				total = null
				lastPercent = -1
				self.postMessage({
					type: "status",
					phase: "loading",
					backend: activeBackend,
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
			loadMs: performance.now() - started,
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
async function choiceProcessor(words: readonly string[], pipe: TextGenerationPipeline) {
	const { LogitsProcessorList, LogitsProcessor } = await import("@huggingface/transformers")
	const ids = new Set<number>()
	for (const word of words) {
		const before = ids.size
		for (const prefix of ["", " "]) {
			for (const spelling of [word, word[0].toUpperCase() + word.slice(1)]) {
				const tokens = pipe.tokenizer.encode(prefix + spelling, { add_special_tokens: false })
				if (tokens.length === 1) ids.add(tokens[0])
			}
		}
		if (ids.size === before) throw new Error("Invalid tool token: " + word)
	}
	const processors = new LogitsProcessorList()
	processors.push(new class extends LogitsProcessor {
		_call(_input: bigint[][], logits: Tensor) {
			const data = logits.data as Float32Array
			const keep = Array.from(ids, id => [id, data[id]])
			data.fill(-Infinity)
			for (const [id, score] of keep) data[id] = score
			return logits
		}
	}())
	return processors
}

const outstanding = new Set<string>()
let inference: Promise<void> = Promise.resolve()
self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
	const msg = event.data
	if (msg.type === "cancel") {
		for (const id of msg.ids ?? []) outstanding.delete(id)
		return
	}
	if (msg.type === "load") {
		try {
			await ensureLoaded()
		} catch {
			// Already posted error message
		}
		return
	}

	if ((msg.type === "generate" || msg.type === "select") && msg.id) {
		outstanding.add(msg.id)
		inference = inference.then(async () => {
			const t0 = performance.now()
			try {
				if (!outstanding.has(msg.id!)) return
				await ensureLoaded()
				if (!generator) throw new Error("Model failed to initialize")
				if (msg.type === "select") {
					if (!msg.choices?.length || !msg.query) throw new Error("Missing skill options")
					const input = msg.query
					let evaluatedOptions = 0
					const report = (count: number) => {
						evaluatedOptions = count
						self.postMessage({ type: "inference", id: msg.id, generated: count, limit: msg.choices!.length, unit: "candidates" })
					}
					report(0)
					const selection = await selectSkill(generator, msg.systemPrompt ?? "", input, msg.choices, report, () => !outstanding.has(msg.id!))
					self.postMessage({ type: "generated", id: msg.id, ok: true, ...selection, evaluatedOptions, ms: Math.round(performance.now() - t0), backend: activeBackend })
					return
				}
				const messages = [
					{ role: "system", content: msg.systemPrompt ?? "You are a concise systems runtime note writer. Reply in 1 short sentence." },
					{ role: "user", content: msg.userPrompt ?? "" },
				]
				const limit = msg.maxNewTokens ?? 48
				let generated = 0
				const report = () => self.postMessage({ type: "inference", id: msg.id, generated, limit })
				report()
				const { TextStreamer } = await import("@huggingface/transformers")
				const streamer = new TextStreamer(generator.tokenizer, {
					skip_prompt: true,
					callback_function: () => {},
					token_callback_function(tokens) {
						generated += tokens.length
						report()
					},
				})
				const output = (await generator(msg.completion ? msg.userPrompt ?? "" : messages, {
					max_new_tokens: limit,
					streamer,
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
					generated,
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
			} finally {
				outstanding.delete(msg.id!)
			}
		})
	}
}
