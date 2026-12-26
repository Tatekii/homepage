import { build, defineConfig } from "vite"

export default defineConfig({
	plugins: [{
		name: "sandbox-renderer",
		// Development modules need CORS in an opaque frame. Serve a single
		// classic script instead of opening the dev server to null origins.
		configureServer(server) {
			server.middlewares.use("/__scene.js", async (_req, res, next) => {
				try {
					const bundles = await build({
						configFile: false, publicDir: false, logLevel: "error",
						worker: { format: "es" },
						build: { write: false, target: "esnext", lib: { entry: "src/sandbox/sceneFrame.ts", name: "Scene", formats: ["iife"] } },
					})
					const entry = [bundles].flat()[0].output.find(file => file.type === "chunk" && file.isEntry)
					if (entry?.type !== "chunk") throw new Error("Missing sandbox renderer.")
					res.writeHead(200, { "Content-Type": "text/javascript" }).end(entry.code)
				} catch (err) { next(err) }
			})
		},
	}],
	worker: {
		format: "es",
	},
	optimizeDeps: {
		exclude: ["@huggingface/transformers"],
	},
	build: {
		target: "esnext",
	},
})
