import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { after, test } from "node:test"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { createServer } from "vite"

const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null } })
after(() => vite.close())
const { SceneGraph } = await vite.ssrLoadModule("/src/engine/SceneGraph.ts")
const { planEdit } = await vite.ssrLoadModule("/src/agent/scenePlan.ts")
const { CameraControls, angleDelta } = await vite.ssrLoadModule("/src/engine/CameraControls.ts")
const { getCommandView, VIEW_IDS } = await vite.ssrLoadModule("/src/engine/commandViews.ts")
const { seatPlan } = await vite.ssrLoadModule("/src/engine/wunderRig.ts")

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

test("the switch skill cycles through every scene and accepts a specific destination", async () => {
	const { nextPlaygroundAction } = await vite.ssrLoadModule("/src/agent/playground.ts")
	const guide = await readFile(new URL("../src/agent/skills/control-room/SKILL.md", import.meta.url), "utf8")
	for (const [prompt, from, to, destination = "toggle"] of [
		["switch scenes", "nerv", "wunder"],
		["换个场景", "wunder", "control"],
		["next scene", "control", "resonant"],
		["下一个场景", "resonant", "nerv"],
		["带我去太古屋", "nerv", "control", "control"],
		["take me to the Oldest House", "resonant", "control", "control"],
		["带我去曼哈顿", "control", "resonant", "resonant"],
	]) {
		const choose = async (_, options) => {
			const target = options.find(option => option.id === "switch:" + destination)
			assert.ok(target.examples.includes(prompt))
			return { text: target.id }
		}
		const result = await nextPlaygroundAction(guide, { projects: [] }, prompt, choose, undefined, undefined, from)
		assert.deepEqual(result, { kind: "scene", action: { type: "switch", location: to } })
	}
})

function cameraFor(location, id, aspect) {
	const view = getCommandView(id, location, aspect < 1)
	const camera = new THREE.PerspectiveCamera(view.fov, aspect, 0.04, location === "resonant" ? 500 : 120)
	const controls = new CameraControls(camera)
	controls.setView(view)
	controls.resize(aspect)
	camera.updateMatrixWorld()
	return camera
}

test("every camera keeps its calibrated eye through extreme zoom, resize and preset changes", () => {
	const camera = new THREE.PerspectiveCamera()
	const controls = new CameraControls(camera)
	for (const [location, ids] of Object.entries(VIEW_IDS)) {
		for (const id of ids) for (const aspect of [390 / 844, 32 / 9]) {
			const view = getCommandView(id, location, aspect < 1)
			const eye = new THREE.Vector3(...view.eye)
			controls.setView(view)
			controls.resize(aspect)
			controls.update()
			assert.ok(eye.distanceTo(camera.position) < 1e-6, location + "/" + id)
			assert.equal(camera.fov, view.fov)
			assert.ok(aspect / camera.zoom <= Math.max(2, view.aspect) + 1e-6)
			controls.dollyIn(0)
			assert.ok(camera.fov >= 8 && camera.fov < view.fov)
			for (let i = 0; i < 8; i++) controls.dollyOut(0)
			assert.ok(camera.fov >= view.fov && camera.fov <= Math.min(98, view.fov * (view.range[4] ?? 1.5)))
			assert.ok(eye.distanceTo(camera.position) < 1e-6)
			controls.rotateLeft(1) // Leave damping active when switching shots.
		}
	}
})

test("free look stays inside each set while exterior orbits clear the cutaway walls", () => {
	const camera = new THREE.PerspectiveCamera()
	const controls = new CameraControls(camera)
	const walls = ({ x, z }) => [x < -9.3, x > 9.3, z < -14.65, z > 12]
	for (const [location, ids] of Object.entries(VIEW_IDS)) for (const id of ids) {
		const view = getCommandView(id, location)
		const eye = new THREE.Vector3(...view.eye), target = new THREE.Vector3(...view.target)
		const heading = new THREE.Spherical().setFromVector3(eye.clone().sub(target))
		for (const side of [-1, 1]) for (const pitch of [-1, 1]) {
			controls.setView(view)
			controls.enableDamping = false
			controls.rotateLeft(side * 2.8)
			controls.rotateUp(pitch * 2)
			const offset = new THREE.Vector3(side * 50, pitch * 50, 50)
			controls.target.add(offset)
			camera.position.add(offset)
			controls.update()
			const { x, y, z } = camera.position
			const turn = angleDelta(controls.getAzimuthalAngle(), heading.theta)
			assert.ok(Math.abs(turn) <= THREE.MathUtils.degToRad(view.range[0]) + 1e-6)
			const drift = view.look ? camera.position.distanceTo(eye) : controls.target.distanceTo(target)
			assert.ok(drift <= view.range[2] + 1e-6, location + "/" + id)
			if (view.look) assert.ok(Math.abs(y - eye.y) <= view.range[3] + 1e-6)
			assert.ok(y > 0.4, id)
			if (location === "nerv") {
				if (view.look) assert.deepEqual(walls(camera.position), walls(eye), id)
				else assert.ok(y > 12 || walls(camera.position).some(Boolean), id)
			}
			if (location === "wunder") assert.ok(Math.hypot(x, y - 3, z) < 20, id)
			if (location === "control") assert.ok(z < 12.4 && Math.abs(x) < 7.5, id)
			if (location === "resonant") assert.ok(Math.abs(x) < 12, id)
		}
	}
})

test("large turns stop on the requested side, including reverse shots across the angle seam", () => {
	const controls = new CameraControls(new THREE.PerspectiveCamera())
	for (const [location, id] of [["nerv", "reverse"], ["nerv", "vice-bay"], ["wunder", "watch"]]) {
		const view = getCommandView(id, location)
		controls.setView(view)
		const limit = view.range[0]
		assert.ok(Math.abs(controls.orbitBy(270) - limit) < 1e-6)
		assert.ok(Math.abs(controls.orbitBy(140)) < 1e-6)
		assert.ok(Math.abs(controls.orbitBy(-270) + limit * 2) < 1e-6)
	}
})

test("open views keep turning through the angle seam and close-ups respond to a drag", () => {
	const camera = new THREE.PerspectiveCamera()
	const controls = new CameraControls(camera)
	for (const [location, id] of [["resonant", "manhattan"], ["control", "communications"], ["wunder", "bridge-deck"],
		["nerv", "hall"], ["wunder", "panorama"], ["wunder", "assembly"]]) {
		const view = getCommandView(id, location)
		controls.setView(view)
		const eye = camera.position.clone(), initial = camera.quaternion.clone()
		for (let i = 0; i < 24; i++) {
			assert.equal(controls.orbitBy(15), 15)
			if (view.look) assert.ok(camera.position.distanceTo(eye) < 1e-6)
			if (i === 11) assert.ok(initial.angleTo(camera.quaternion) > 2)
			if (location === "wunder") assert.ok(camera.position.z < 13.2, id)
		}
		assert.ok(camera.position.distanceTo(eye) < 1e-6)
		assert.ok(initial.angleTo(camera.quaternion) < 1e-6)
	}
	for (const [location, id] of [["wunder", "watch"], ["wunder", "captain"], ["nerv", "consoles"], ["resonant", "relay"]]) {
		const view = getCommandView(id, location)
		controls.setView(view)
		controls.resize(16 / 9)
		const eye = camera.position.clone(), initial = camera.quaternion.clone()
		controls.rotateLeft(2 * Math.PI * controls.rotateSpeed / 4)
		for (let i = 0; i < 90; i++) controls.update()
		assert.ok(initial.angleTo(camera.quaternion) > .32, id)
		assert.ok(camera.position.distanceTo(eye) < 1e-6)
		const direction = camera.quaternion.clone()
		controls.dollyIn(.5)
		controls.update()
		assert.ok(camera.fov < view.fov && direction.angleTo(camera.quaternion) < 1e-6)
		controls.setView(view)
		assert.ok(initial.angleTo(camera.quaternion) < 1e-6)
	}
})

test("agent edits, focus and undo respect the current lens and restore the full pose", () => {
	const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
	const controls = new CameraControls(camera)
	const view = getCommandView("communications", "control")
	controls.setView(view)
	const panel = new THREE.Mesh(new THREE.BoxGeometry())
	panel.name = "panel"
	panel.position.set(...view.target)
	scene.add(panel)
	const graph = new SceneGraph(scene, camera, controls)
	const eye = camera.position.clone(), target = controls.target.clone()
	for (const [field, value] of [["position", [1, 68, 89]], ["target", [-60, 7, 35]], ["fov", 110]]) {
		graph.apply({ op: "set", id: "camera", field, value })
		assert.ok(camera.position.z < 12.4 && camera.position.distanceTo(eye) <= view.range[2] + 1e-6)
		assert.ok(camera.fov <= view.fov * view.range[4])
		graph.apply({ op: "undo" })
		assert.ok(camera.position.distanceTo(eye) < 1e-6 && controls.target.distanceTo(target) < 1e-6)
	}
	graph.apply({ op: "focus", id: "panel" })
	assert.ok(camera.fov < view.fov && camera.position.distanceTo(eye) < 1e-6)
	graph.apply({ op: "undo" })
	assert.equal(camera.fov, view.fov)
	// A point behind the starting eye is now reachable without crossing the rear wall.
	panel.position.z = 12.3
	panel.position.y = eye.y
	graph.apply({ op: "focus", id: "panel" })
	assert.ok(camera.getWorldDirection(new THREE.Vector3()).z > .99)
	graph.apply({ op: "undo" })
	panel.position.z = eye.z + camera.far + 10
	assert.throws(() => graph.apply({ op: "focus", id: "panel" }), /Outside/)
	assert.ok(camera.position.distanceTo(eye) < 1e-6 && controls.target.distanceTo(target) < 1e-6)
})

test("Communications keeps the sign and passage above the clickable hotline on wide and narrow screens", async () => {
	const { buildTelephone } = await vite.ssrLoadModule("/src/engine/telephone.ts")
	const { phone } = buildTelephone()
	phone.updateMatrixWorld()
	const ray = new THREE.Raycaster()
	const center = new THREE.Box3().setFromObject(phone).getCenter(new THREE.Vector3())
	for (const aspect of [16 / 9, 390 / 844]) {
		const camera = cameraFor("control", "communications", aspect)
		const sign = new THREE.Vector3(1.75, 4.99, 4.11).project(camera)
		const door = new THREE.Vector3(0, 4, -10).project(camera)
		const dial = center.clone().project(camera)
		assert.ok(sign.x < 1 && sign.y < 1 && sign.y > door.y && door.y > dial.y && dial.y > -0.8)
		for (const view of [camera, cameraFor("control", "hotline", aspect)]) {
			const p = center.clone().project(view)
			ray.setFromCamera(new THREE.Vector2(p.x, p.y), view)
			assert.ok(ray.intersectObject(phone).length > 0)
		}
	}
})

test("the two dispatch banks switch from model and sandbox progress to session counts", async () => {
	const { updateDispatch } = await vite.ssrLoadModule("/src/engine/bureauMail.ts")
	const lights = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 8)
	const active = 0xffb44c, color = new THREE.Color()
	const state = () => Array.from({ length: lights.count }, (_, i) => {
		lights.getColorAt(i, color)
		return Number(color.getHex() === active)
	})
	const gate = { armed: false, model: { progress: 50 }, sandbox: "checking", probe: true }
	updateDispatch(lights, { gate }, active)
	assert.deepEqual(state(), [1, 1, 0, 0, 1, 0, 0, 0])
	gate.armed = true
	updateDispatch(lights, { gate, contextCount: 1, events: [{}, {}, {}] }, active)
	assert.deepEqual(state(), [1, 0, 0, 0, 1, 1, 1, 0])
})

test("both sets of receiver dials follow real transfer, inference and routing measurements", async () => {
	const { deskReadings } = await vite.ssrLoadModule("/src/engine/bureauTerminals.ts")
	const model = { phase: "loading", transfer: { loaded: 246, total: 984 } }
	const trace = { gate: { model }, contextCount: 0, events: [] }
	const boot = deskReadings(trace)
	assert.equal(boot[3].ratio, 0.25)
	assert.equal(boot[1].value, "--")
	model.phase = "ready"
	model.transfer = null
	model.work = { generated: 3, limit: 5 }
	trace.contextCount = 7
	trace.events = [{ latencyMs: 57.4 }, { latencyMs: 124.3 }, { status: "running" }]
	const active = deskReadings(trace)
	assert.deepEqual(active.map(r => r.value), ["7", "124.3", "3", "60"])
	assert.deepEqual(active.map(r => r.ratio), [.35, 1, .15, .6])
	model.work = null
	assert.equal(deskReadings(trace)[3].ratio, 1)
})

test("Manhattan crews work at their desks, stop for a radio call and resume the same patrol", async () => {
	const { FieldCrew } = await vite.ssrLoadModule("/src/engine/resonantCrew.ts")
	const { finishes } = await vite.ssrLoadModule("/src/engine/bureauMaterials.ts")
	const scene = new THREE.Scene(), dispatch = new THREE.Group(), radio = new THREE.Group()
	scene.add(dispatch, radio)
	const crew = new FieldCrew(scene, finishes(), dispatch, radio)
	const read = group => crew.read().find(team => team.group === group)
	assert.deepEqual(crew.read().map(t => [t.group, t.count]), [["watch", 1], ["chart", 2], ["service", 1], ["console", 2]])
	assert.ok(dispatch.getObjectByName("crew-console-1"))
	assert.ok(radio.getObjectByName("crew-console-2"))
	const guard = scene.getObjectByName("crew-watch-1")
	for (const aspect of [390 / 844, 16 / 9]) {
		const camera = cameraFor("resonant", "checkpoint", aspect)
		const guardHead = guard.localToWorld(new THREE.Vector3(0, 1.66, 0)).project(camera)
		assert.ok(Math.abs(guardHead.x) < .9 && Math.abs(guardHead.y) < .9)
	}
	const patrol = scene.getObjectByName("crew-service-1").children[0]
	const position = () => patrol.getWorldPosition(new THREE.Vector3())
	const start = position()
	for (let i = 0; i < 40; i++) crew.update(.05, "idle", false)
	const stop = position()
	assert.ok(stop.z < start.z - 1)
	crew.assign("service", "report", "idle", false, false)
	for (let i = 0; i < 60; i++) crew.update(.05, "tool", false)
	assert.equal(read("service").reporting, 1)
	assert.equal(read("watch").reporting, 1)
	assert.equal(read("console").working, 2)
	assert.deepEqual(position(), stop)
	crew.assign("all", "auto", "idle", false, true)
	for (let i = 0; i < 20; i++) crew.update(0, "idle", false)
	assert.deepEqual(position(), stop)
	let far = start.z
	for (let i = 0; i < 300; i++) {
		crew.update(.05, "idle", false)
		const { x, z } = position()
		assert.ok(x > .3 && x < 1.1 && z > -4.5 && z < 3.2)
		far = Math.min(far, z)
	}
	assert.ok(far < -4 && position().z > far + 1)
	crew.update(.05, "idle", true)
	assert.ok(crew.read().every(t => t.reporting === t.count))
	scene.updateMatrixWorld()
	scene.traverse(node => assert.ok(node.matrixWorld.elements.every(Number.isFinite)))
})

test("the field rack changes from download progress to the last six event phases", async () => {
	const { updateRack } = await vite.ssrLoadModule("/src/engine/resonantStreet.ts")
	const channels = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 30)
	const trace = { gate: { armed: false, model: { progress: 50 } }, events: [] }
	const read = i => {
		const lamp = new THREE.Color()
		channels.getColorAt(i, lamp)
		return lamp.getHex()
	}
	updateRack(channels, trace)
	assert.equal(read(14), 0xffb34e)
	assert.equal(read(15), 0x342b20)
	trace.gate.armed = true
	trace.events.push({ phase: "reason", status: "done" }, { phase: "act", status: "error" })
	updateRack(channels, trace)
	assert.equal(read(2), 0xff2718)
	assert.equal(read(6), 0x9ee079)
	assert.equal(read(14), 0x342b20)
})

test("the bridge deck keeps the two officers staggered above the port consoles", () => {
	const camera = cameraFor("wunder", "bridge-deck", 1200 / 625)
	const project = (n, height) => {
		const [x, y, z] = seatPlan[n - 1]
		const p = new THREE.Vector3(x, y + height, z).project(camera)
		return { x: (p.x + 1) / 2, y: (1 - p.y) / 2 }
	}
	const captain = project(1, 1.68), deputy = project(2, 1.48)
	assert.ok(Math.abs(captain.x - 0.52) < 0.03 && Math.abs(captain.y - 0.25) < 0.05)
	assert.ok(Math.abs(deputy.x - 0.65) < 0.04 && Math.abs(deputy.y - 0.35) < 0.06)
	assert.ok(project(5, 1.45).x < project(3, 1.45).x && project(3, 1.45).x < captain.x)
	assert.ok(project(5, 1.45).y > project(3, 1.45).y)
})

test("the Manhattan approach has an unobstructed view of the signal through the folded blocks", async () => {
	const { buildCity } = await vite.ssrLoadModule("/src/engine/resonantCity.ts")
	const city = buildCity()
	city.updateMatrixWorld()
	const ray = new THREE.Raycaster()
	for (const aspect of [16 / 9, 390 / 844]) {
		const camera = cameraFor("resonant", "manhattan", aspect)
		for (let i = 0; i < 16; i++) {
			const a = i * Math.PI / 8
			const point = new THREE.Vector3(1 + 10 * Math.cos(a), 30 + 10 * Math.sin(a), -95)
			ray.far = camera.position.distanceTo(point)
			ray.set(camera.position, point.clone().sub(camera.position).normalize())
			assert.equal(ray.intersectObject(city).length, 0, "occluded at " + i)
			assert.ok(point.project(camera).toArray().every(n => Math.abs(n) < 1))
		}
	}
})

test("the Wunder overview fits every station in landscape, portrait and reverse", () => {
	assert.equal(seatPlan.length, 9)
	for (const [id, aspect] of [["panorama", 1440 / 880], ["bridge-deck", 390 / 844], ["reverse", 16 / 9]]) {
		const camera = cameraFor("wunder", id, aspect)
		for (const [i, [x, y, z]] of seatPlan.entries()) {
			const center = new THREE.Vector3(x, y + 1, z).project(camera)
			assert.ok(center.toArray().every(v => Math.abs(v) < 1), id + " cropped pod " + (i + 1))
		}
	}
})

test("all nine pods use live CRT and scope feeds, including the vacant seat", async () => {
	const { CommandCrew } = await vite.ssrLoadModule("/src/engine/commandCrew.ts")
	const { buildWunderPod } = await vite.ssrLoadModule("/src/engine/wunderPods.ts")
	const { createMagiIndicator, MAGI_ROLES } = await vite.ssrLoadModule("/src/engine/magiIndicators.ts")
	const ramp = new THREE.DataTexture()
	const crew = new CommandCrew(ramp, "flight")
	const stations = Object.fromEntries(MAGI_ROLES.map(role => [role, new THREE.Texture()]))
	const feeds = { main: new THREE.Texture(), ribbon: new THREE.Texture(), stations }
	const scene = new THREE.Scene()
	for (let i = 1; i <= seatPlan.length; i++) {
		const circuit = stations[MAGI_ROLES[(i - 1) % 3]]
		const pod = buildWunderPod(i, crew, feeds, ramp, createMagiIndicator(circuit))
		scene.add(pod)
		const material = label => pod.getObjectByName("pod-" + i + "-" + label).material
		assert.equal(material("scope").map, feeds.ribbon)
		assert.equal(material("rear").uniforms.signal.value, circuit)
		assert.equal(material("display").uniforms.signal.value, i <= 2 || i === 9 ? feeds.main : circuit)
		for (const side of ["port", "starboard"]) assert.ok(Object.values(stations).includes(material(side).uniforms.signal.value))
		assert.equal(crew.read().reduce((n, group) => n + group.count, 0), i < 7 ? i : i - 1)
	}
	const eye = new THREE.PerspectiveCamera()
	const nodes = new SceneGraph(scene, eye, new OrbitControls(eye)).snapshot()
	for (const prompt of ["Inspect seat 07", "查看七号座舱的属性"]) {
		const edit = await planEdit(prompt, nodes, undefined, assert.fail, async () => "read")
		assert.deepEqual(edit, { op: "read", id: "pod-7" })
	}
	crew.dispose()
})
