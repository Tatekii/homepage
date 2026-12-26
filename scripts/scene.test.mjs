import assert from "node:assert/strict"
import { after, test } from "node:test"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { createServer } from "vite"

const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null } })
after(() => vite.close())
const { SceneGraph } = await vite.ssrLoadModule("/src/engine/SceneGraph.ts")
const { planEdit } = await vite.ssrLoadModule("/src/agent/scenePlan.ts")

function room() {
	const scene = new THREE.Scene()
	const camera = new THREE.PerspectiveCamera()
	camera.position.z = 8
	const group = new THREE.Group()
	group.name = "assembly"
	group.position.set(2, 3, -4)
	group.scale.setScalar(2)
	const panel = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
	group.add(panel, panel.clone())
	scene.add(group)
	return new SceneGraph(scene, camera, new OrbitControls(camera))
}

test("placements use the current world position and undo restores the previous state", async () => {
	const graph = room()
	const addRing = async () => {
		// Stub inference only. Name resolution, slot binding and rendering data are real.
		const edit = await planEdit("Add a ring 2.35 meters above assembly", graph.snapshot(), undefined,
			async () => "create", async (_, choices) => "up" in choices ? "up" : "change")
		graph.apply(edit)
		return graph.resolve(edit.id).fields.position
	}
	const first = await addRing()
	graph.apply({ op: "add", id: "assembly", field: "position", value: [0, 0.33, 0] })
	const second = await addRing()
	assert.deepEqual(first, [2, 5.35, -4])
	assert.ok(Math.abs(second[1] - first[1] - 0.33) < 1e-6)
	graph.apply({ op: "undo" })
	assert.throws(() => graph.resolve("ring-2"))
	graph.apply({ op: "undo" })
	assert.deepEqual(graph.resolve("assembly").fields.position, [2, 3, -4])
})

test("mesh edits respect parent transforms, shared materials and bounds", () => {
	const graph = room()
	const id = "assembly/0"
	graph.apply({ op: "set", id, field: "position", value: [1, 6, 2] })
	graph.apply({ op: "set", id, field: "color", value: "#ff00ff" })
	assert.equal(graph.resolve(id).fields.color, "#ff00ff")
	assert.equal(graph.resolve("assembly/1").fields.color, "#ffffff")
	assert.throws(() => graph.apply({ op: "remove", id }))
	assert.throws(() => graph.apply({ op: "set", id, field: "position", value: [0, 201, 2] }))
	assert.deepEqual(graph.resolve(id).fields.position, [1, 6, 2])
	graph.apply({ op: "undo" })
	assert.equal(graph.resolve(id).fields.color, "#ffffff")
})
