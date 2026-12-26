import type { TextGenerationPipeline, Tensor } from "@huggingface/transformers"

export interface SkillQuery {
	request: string
	examples: string[][]
	zh: boolean
}

// Use the local language model as a sentence encoder. After the same short
// template, related requests predict similar continuations. Cache the public
// examples only. Every visitor request gets a fresh forward pass.
const exampleVectors = new Map<string, Float32Array>()
const width = 2048

// An optional, precomputed index saves hundreds of forward passes on CPU.
// Keys are the full public examples. New or edited examples miss the cache.
export async function loadSkillIndex(mirror = false) {
	const url = mirror ? new URL("./skills/control-room/smollm2-q4-ms.bin", import.meta.url)
		: new URL("./skills/control-room/smollm2-q4.bin", import.meta.url)
	const response = await fetch(url)
	if (!response.ok) return
	const data = new Uint8Array(await response.arrayBuffer())
	const offset = data.indexOf(10) + 1
	if (!offset) return
	const examples: string[] = JSON.parse(new TextDecoder().decode(data.subarray(0, offset)))
	if (data.length !== offset + examples.length * width) return
	for (const [i, example] of examples.entries()) {
		const row = new Int8Array(data.buffer, offset + i * width, width)
		const norm = Math.sqrt(row.reduce((sum, x) => sum + x * x, 0))
		if (norm) exampleVectors.set(example, Float32Array.from(row, x => x / norm))
	}
}

export async function encode(pipe: TextGenerationPipeline, sentences: string[]) {
	const { Tensor: Input } = await import("@huggingface/transformers")
	const prompts = sentences.map(sentence => 'Sentence: "' + sentence.toLowerCase().replace(/[!?.。？！]+$/u, "") + '" means')
	const { input_ids, attention_mask } = pipe.tokenizer(prompts, { padding: true, add_special_tokens: false })
	const keep = new Input("int64", [BigInt(input_ids.dims[1])], [])
	let output: Record<string, Tensor> | undefined
	try {
		output = await pipe.model({ input_ids, attention_mask, num_logits_to_keep: keep }) as Record<string, Tensor>
		const logits = output.logits
		const data = (logits.location === "cpu" ? logits.data : await logits.ort_tensor.getData()) as Float32Array
		const [, rows, vocab] = logits.dims
		// Pool the model's predictions across the sentence. Weight later words
		// more heavily, since the causal model has seen more context by then.
		return sentences.map((_, i) => {
			const vector = new Float32Array(width)
			const token = new Float32Array(width)
			let position = 0
			for (let t = 0; t < rows; t++) {
				const row = i * rows + t
				if (!attention_mask.data[row]) continue
				position++
				let mean = 0
				for (let j = 0; j < width; j++) {
					token[j] = data[row * vocab + Math.floor(j * vocab / width)]
					mean += token[j] / width
				}
				let length = 0
				for (let j = 0; j < width; j++) {
					token[j] -= mean
					length += token[j] ** 2
				}
				const weight = position / (Math.sqrt(length) || 1)
				for (let j = 0; j < width; j++) vector[j] += weight * token[j]
			}
			const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1
			for (let j = 0; j < width; j++) vector[j] /= norm
			return vector
		})
	} finally {
		input_ids.dispose()
		attention_mask.dispose()
		keep.dispose()
		if (output) for (const tensor of Object.values(output)) tensor.dispose()
	}
}

function similarity(a: Float32Array, b: Float32Array, center: Float32Array) {
	let product = 0, aa = 0, bb = 0
	for (let i = 0; i < width; i++) {
		const x = a[i] - center[i], y = b[i] - center[i]
		product += x * y
		aa += x * x
		bb += y * y
	}
	return product / (Math.sqrt(aa * bb) || 1)
}

export async function selectSkill(
	pipe: TextGenerationPipeline, query: SkillQuery, choices: readonly string[],
	report: (done: number) => void, cancelled: () => boolean,
): Promise<{ text: string; alternatives?: string[] }> {
	const tokens = pipe.tokenizer.encode(query.request, { add_special_tokens: false })
	if (!tokens.length || tokens.length > 160) return { text: "" }

	// Batch similar lengths to keep temporary WebGPU buffers small.
	const examples = query.examples.flat()
	const missing = [...new Set(examples)].filter(text => !exampleVectors.has(text))
	missing.sort((a, b) => a.length - b.length)
	for (let i = 0; i < missing.length; i += 8) {
		if (cancelled()) throw new Error("Selection cancelled.")
		// The bundled index may finish loading during the first request.
		const batch = missing.slice(i, i + 8).filter(text => !exampleVectors.has(text))
		if (!batch.length) continue
		const vectors = await encode(pipe, batch)
		batch.forEach((text, index) => exampleVectors.set(text, vectors[index]))
		report(query.examples.filter(group => group.every(text => exampleVectors.has(text))).length)
	}
	if (cancelled()) throw new Error("Selection cancelled.")
	const [request] = await encode(pipe, [query.request])
	const center = new Float32Array(width)
	for (const example of examples) {
		const vector = exampleVectors.get(example)!
		for (let i = 0; i < width; i++) center[i] += vector[i] / examples.length
	}
	const ranked = choices.map((text, i) => {
		const matches = query.examples[i].map(example => ({
			example, score: similarity(request, exampleVectors.get(example)!, center),
		}))
		return { text, ...matches.sort((a, b) => b.score - a.score)[0] }
	}).sort((a, b) => b.score - a.score)
	const [first, second] = ranked
	report(choices.length)
	if (!Number.isFinite(first.score) || first.score < 0.4) return { text: "" }
	// A request to leave something alone may name exactly the same target.
	// Contrast the winning action with its negated forms in the same space.
	if (choices.includes("keep") && first.text !== "keep" && first.score < 0.96) {
		if (cancelled()) throw new Error("Selection cancelled.")
		const prefixes = query.zh ? ["别", "不要", "请不要", "请", "帮我", "我想"]
			: ["don't ", "do not ", "please don't ", "please ", "could you ", "I want to "]
		const variants = await encode(pipe, prefixes.map(prefix => prefix + first.example))
		const scores = variants.map(v => similarity(request, v, center))
		const positive = Math.max(first.score, ...scores.slice(3))
		if (Math.max(...scores.slice(0, 3)) > positive + 0.06) return { text: "keep" }
		first.score = positive
	}
	if (first.text === "keep") return { text: "keep" }
	if (second && (first.example === second.example || (first.score < 0.99 && first.score - second.score < 0.035))) {
		return { text: "", alternatives: [first.text, second.text] }
	}
	// Browser handoffs need a clear destination, particularly when several
	// catalog entries differ only by their position in the returned list.
	const tool = first.text.split(":")[0]
	if ((tool === "open" || tool === "email") && first.score < 0.8) {
		return { text: "", alternatives: [first.text, "keep"] }
	}
	return { text: first.text }
}
