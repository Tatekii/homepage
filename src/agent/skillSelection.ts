import type { Tensor, TextGenerationPipeline } from "@huggingface/transformers"

export interface SkillQuery {
	request: string
	context: string
	completed: string[]
	zh: boolean
	plan?: boolean
	strict?: boolean
	finish?: string
	sequence?: boolean
	authorize?: string
}

// Teacher forcing measures the model's probability of the actual words in a request.
// Every candidate uses the same tokenizer, causal model and normalization.
async function likelihood(pipe: TextGenerationPipeline, prefix: string, tokens: number[]) {
	const { Tensor: Input } = await import("@huggingface/transformers")
	const context = pipe.tokenizer.encode(prefix, { add_special_tokens: false })
	const ids = [...context, ...tokens.slice(0, -1)]
	const input = new Input("int64", BigInt64Array.from(ids, BigInt), [1, ids.length])
	const mask = new Input("int64", new BigInt64Array(ids.length).fill(1n), [1, ids.length])
	const keep = new Input("int64", [BigInt(tokens.length)], [])
	let out: Record<string, Tensor> | undefined
	try {
		out = await pipe.model({ input_ids: input, attention_mask: mask, num_logits_to_keep: keep }) as Record<string, Tensor>
		const logits = out.logits
		const data = (logits.location === "cpu" ? logits.data : await logits.ort_tensor.getData()) as Float32Array
		const vocab = logits.dims[2]
		return tokens.map((id, i) => {
			const offset = (logits.dims[1] - tokens.length + i) * vocab
			let maximum = -Infinity
			for (let j = offset; j < offset + vocab; j++) if (data[j] > maximum) maximum = data[j]
			let denominator = 0
			for (let j = offset; j < offset + vocab; j++) denominator += Math.exp(data[j] - maximum)
			return data[offset + id] - maximum - Math.log(denominator)
		})
	} finally {
		input.dispose()
		mask.dispose()
		keep.dispose()
		if (out) for (const tensor of Object.values(out)) tensor.dispose()
	}
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length)
const baseline = new Map<string, number>()

/** Symmetric language-model retrieval. The reverse direction subtracts a content-free baseline. */
export async function selectSkill(
	pipe: TextGenerationPipeline, guide: string, query: SkillQuery, choices: readonly string[], report: (i: number) => void, cancelled: () => boolean = () => false,
): Promise<{ text: string; alternatives?: string[] }> {
	const encode = (s: string) => pipe.tokenizer.encode(s, { add_special_tokens: false }).slice(0, 100)
	const target = pipe.tokenizer.encode(query.request, { add_special_tokens: false })
	// A qualification or a refusal may be the last part of the instruction.
	if (!target.length || target.length > 100 || !choices.length) return { text: "" }
	const reverse = (user: string) => query.zh ? "请求：" + user + "\n服务：" : "Request: " + user + "\nService: "
	const prompt = (service: string) => query.zh ? "服务：" + service + "\n用户的请求：" : "Service: " + service + "\nThe visitor asks: "
	const context = [guide, query.context].filter(Boolean).join("\n") + "\n"
	const evidence: number[][] = []
	const forward: number[] = [], reverseGain: number[] = []
	for (const [i, item] of choices.entries()) {
		if (cancelled()) throw new Error("Selection cancelled.")
		const words = encode(item)
		const label = (query.zh ? "zh/" : "en/") + item
		let neutral = baseline.get(label)
		if (neutral === undefined) {
			neutral = mean(await likelihood(pipe, reverse("—"), words))
			if (baseline.size >= 180) baseline.clear()
			baseline.set(label, neutral)
		}
		const direct = await likelihood(pipe, context + prompt(item), target)
		const relevance = mean(await likelihood(pipe, reverse(query.request), words)) - neutral
		forward.push(mean(direct))
		reverseGain.push(relevance)
		const cumulative = [0]
		for (const value of direct) cumulative.push(cumulative.at(-1)! + value + 0.5 * relevance)
		evidence.push(cumulative)
		report(i + 1)
	}
	const n = target.length
	const minSpan = Math.min(3, n)
	// Compare whole-request plans to contiguous sub-requests in the visitor's original order.
	// An extra segment must earn back the model-selection cost of adding another cut to the request.
	const penalty = Math.log(Math.max(2, n)) / 2
	const scores = evidence.map(row => row[n])
	const singleBest = Math.max(...scores)
	let unresolvedOrder = false
	const previous = query.completed.map(d => choices.indexOf(d)).filter(i => i >= 0)
	if (previous.length) {
		let covered = evidence[previous[0]]
		for (const prior of previous.slice(1)) {
			const next = evidence[prior]
			covered = covered.map((_, end) => {
				let score = -Infinity
				for (let k = minSpan; k + minSpan <= end; k++) score = Math.max(score, covered[k] + next[end] - next[k])
				return score
			})
		}
		for (const [i, row] of evidence.entries()) {
			scores[i] = -Infinity
			for (let k = minSpan; k + minSpan <= n; k++) scores[i] = Math.max(scores[i], covered[k] + row[n] - row[k] - penalty)
		}
		if (Math.max(...scores) <= covered[n]) {
			if (query.sequence && previous.length === 1) unresolvedOrder = true
			else return { text: query.finish ?? "" }
		}
	} else if (query.plan) {
		for (const [i, row] of evidence.entries()) {
			for (const [j, next] of evidence.entries()) {
				if (i === j) continue
				for (let k = minSpan; k + minSpan <= n; k++) scores[i] = Math.max(scores[i], row[k] + next[n] - next[k] - penalty)
			}
		}
	}
	if (query.plan && query.sequence && !previous.length && Math.max(...scores) < singleBest + penalty) unresolvedOrder = true
	let best = 0
	for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i
	const other = Math.max(...scores.filter((_, i) => i !== best))
	const disagreement = query.strict && (Math.max(...forward) - forward[best] > 0.08 || Math.max(...reverseGain) - reverseGain[best] > 0.10)
	const margin = choices[best] === query.authorize ? 0.48 : query.strict ? 0.065 : 0.027
	if (unresolvedOrder || !Number.isFinite(scores[best]) || disagreement || (scores[best] - other) / n < margin) {
		const ordered = choices.map((text, i) => ({ text, score: scores[i] })).sort((a, b) => b.score - a.score)
		return { text: "", alternatives: ordered.slice(0, 3).map(row => row.text) }
	}
	return { text: choices[best] }
}
