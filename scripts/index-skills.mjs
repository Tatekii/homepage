// Optional refresh after editing the public examples or changing SmolLM2.
// Pass a local Transformers model directory to run without network access.
import { readFile, writeFile } from "node:fs/promises"
import { dirname, basename, resolve } from "node:path"
import { env, pipeline } from "@huggingface/transformers"
import { createServer } from "vite"

const folder = "src/agent/skills/control-room/"
const guide = await readFile(folder + "SKILL.md", "utf8")
const server = await createServer({ server: { middlewareMode: true, ws: false, watch: null } })
try {
	const { nextPlaygroundAction } = await server.ssrLoadModule("/src/agent/playground.ts")
	const { encode } = await server.ssrLoadModule("/src/agent/skillSelection.ts")
	const { PORTFOLIO_TARGETS } = await server.ssrLoadModule("/src/config/identity.ts")
	const { MODEL_ID, MODEL_DTYPE } = await server.ssrLoadModule("/src/config/localModel.ts")
	const projects = Object.entries(PORTFOLIO_TARGETS).filter(([, p]) => p.summary).map(([id, p]) => ({ id, label: p.label }))
	const { relations, motion, placement } = await server.ssrLoadModule("/src/agent/scenePlan.ts")
	const samples = new Set([...Object.values(relations), ...Object.values(motion), ...Object.values(placement)].flat().flatMap(group => group.split(" / ")))
	for (const prompt of ["en", "中文"]) {
		for (const selected of [null, ...projects]) {
			await nextPlaygroundAction(guide, { projects, selected }, prompt, async (_, options) => {
				for (const option of options) for (const text of option.examples) samples.add(text)
				return { text: "help" }
			})
		}
	}

	const local = process.argv[2] && resolve(process.argv[2])
	if (local) {
		env.allowRemoteModels = false
		env.localModelPath = dirname(local)
	}
	const pipe = await pipeline("text-generation", local ? basename(local) : MODEL_ID, { dtype: MODEL_DTYPE, device: "cpu", session_options: { intraOpNumThreads: 4 } })
	const examples = [...samples].sort((a, b) => a.length - b.length)
	const rows = [Buffer.from(JSON.stringify(examples) + "\n")]
	for (let i = 0; i < examples.length; i += 8) {
		for (const vector of await encode(pipe, examples.slice(i, i + 8))) {
			const scale = 127 / Math.max(...vector.map(Math.abs))
			rows.push(Buffer.from(Int8Array.from(vector, v => Math.round(v * scale))))
		}
	}
	await pipe.dispose()
	const file = process.argv.includes("--mirror") ? "smollm2-q4-ms.bin" : "smollm2-q4.bin"
	await writeFile(folder + file, Buffer.concat(rows))
	console.log("Indexed", examples.length, "public examples.")
} finally {
	await server.close()
}
