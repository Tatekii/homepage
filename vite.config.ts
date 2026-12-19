import { defineConfig } from "vite"

export default defineConfig({
	worker: {
		format: "es",
	},
	optimizeDeps: {
		exclude: ["@huggingface/transformers"],
	},
	build: {
		target: "esnext",
		rollupOptions: {
			output: {
				manualChunks(id) {
					if (id.includes("node_modules/three/")) {
						return "three"
					}
					return undefined
				},
			},
		},
	},
})
