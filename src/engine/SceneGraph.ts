import * as THREE from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { SceneEdit, SceneNode, SceneValue, Vec3 } from "./CommandStage"

const degrees = THREE.MathUtils.radToDeg
const radians = THREE.MathUtils.degToRad
const format = (value: SceneValue): string => Array.isArray(value) ? value.map(format).join(", ")
	: typeof value === "number" ? String(+value.toFixed(4)) : String(value)
const validColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
function bounded(value: unknown, min: number, max: number): number {
	if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
		throw new Error("Expected a finite value between " + min + " and " + max + ".")
	return value
}
function vector(value: SceneValue, min: number, max: number): Vec3 {
	if (!Array.isArray(value) || value.length !== 3) throw new Error("Expected three coordinates.")
	return value.map(n => bounded(n, min, max)) as Vec3
}

// The renderer owns every reference. Outside the frame there are only IDs,
// numeric values and edit instructions, never a Three object or a JS source string.
export class SceneGraph {
	private readonly nodes = new Map<string, THREE.Object3D>()
	private readonly created = new Set<THREE.Mesh>()
	private readonly materials = new Set<THREE.Material>()
	private readonly extent: number
	private readonly history: Array<() => string> = []

	constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private orbit: OrbitControls, private ramp?: THREE.Texture) {
		this.extent = scene.userData.extent ?? 90
		this.nodes.set("camera", camera)
		this.nodes.set("room", scene)
		scene.traverse(node => {
			if (node.name) this.nodes.set(node.name, node)
		})
	}

	// Named assemblies are listed at the top level. Even anonymous individual
	// meshes can be addressed by following child indices, e.g. bridge/0/1.
	private find(id: string) {
		const [name, ...indices] = id.split("/")
		let obj = this.nodes.get(name)
		for (const index of indices) obj = /^\d+$/.test(index) ? obj?.children[Number(index)] : undefined
		if (!obj) throw new Error("Object not found: " + id)
		return obj
	}

	private describe(id: string, obj: THREE.Object3D): SceneNode {
		const fields: SceneNode["fields"] = {}
		if (obj === this.scene && this.scene.fog instanceof THREE.FogExp2) {
			fields.density = this.scene.fog.density
			fields.color = "#" + this.scene.fog.color.getHexString()
		} else {
			fields.position = obj.getWorldPosition(new THREE.Vector3()).toArray()
			if (obj === this.camera) {
				fields.fov = this.camera.fov
				fields.target = this.orbit.target.toArray()
			} else {
				fields.visible = obj.visible
				fields.rotation = [degrees(obj.rotation.x), degrees(obj.rotation.y), degrees(obj.rotation.z)]
				fields.scale = obj.scale.toArray()
				if (obj instanceof THREE.Light) {
					fields.intensity = obj.intensity
					fields.color = "#" + obj.color.getHexString()
				} else if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material && !(obj.material instanceof THREE.ShaderMaterial)) {
					if ("color" in obj.material && obj.material.color instanceof THREE.Color) fields.color = "#" + obj.material.color.getHexString()
					fields.opacity = obj.material.opacity
				}
			}
		}
		return { id, kind: obj.type, fields, children: obj.children.length }
	}

	resolve(path: string) {
		return this.describe(path, this.find(path))
	}

	snapshot(): SceneNode[] {
		return Array.from(this.nodes, ([id, obj]) => this.describe(id, obj))
	}

	private write(obj: THREE.Object3D, field: string, value: SceneValue) {
		if (!Object.hasOwn(this.describe("", obj).fields, field)) throw new Error("This object does not expose " + field + ".")
		switch (field) {
			case "position": case "target": {
				const point = new THREE.Vector3(...vector(value, -this.extent, this.extent))
				if (obj === this.camera && point.distanceTo(field === "target" ? obj.position : this.orbit.target) < 0.1)
					throw new Error("The camera cannot sit on its target.")
				if (field === "target") this.orbit.target.copy(point)
				else obj.position.copy(obj.parent ? obj.parent.worldToLocal(point) : point)
				break
			}
			case "rotation": {
				const [x, y, z] = vector(value, -36000, 36000)
				obj.rotation.set(radians(x), radians(y), radians(z))
				break
			}
			case "scale": obj.scale.set(...vector(value, 0.001, 100)); break
			case "fov": this.camera.fov = bounded(value, 8, 110); break
			case "intensity": (obj as THREE.Light).intensity = bounded(value, 0, 12); break
			case "density": (this.scene.fog as THREE.FogExp2).density = bounded(value, 0, 0.2); break
			case "visible":
				if (typeof value !== "boolean") throw new Error("Visibility must be true or false.")
				obj.visible = value
				obj.userData.hiddenByAgent = !value
				break
			case "color": case "opacity": {
				if (field === "color" && !validColor(value)) throw new Error("Use a six-digit hex color.")
				if (field === "opacity") bounded(value, 0, 1)
				if (obj === this.scene) this.scene.fog!.color.set(value as string)
				else if (obj instanceof THREE.Light) obj.color.set(value as string)
				else if (obj instanceof THREE.Mesh) {
					// Many consoles and lamps share materials. Isolate before editing.
					if (!this.materials.has(obj.material)) {
						obj.material = obj.material.clone()
						this.materials.add(obj.material)
					}
					if (field === "color") obj.material.color.set(value)
					else {
						obj.material.opacity = value
						obj.material.transparent = true
						obj.material.needsUpdate = true
					}
				}
				break
			}
			default: throw new Error("Unknown field.")
		}
		if (obj === this.camera) this.syncCamera()
	}

	private syncCamera() {
		// A target supplied by the agent must stay in the same pan range as a drag.
		this.orbit.target.sub(this.orbit.cursor).clampLength(0, this.orbit.maxTargetRadius).add(this.orbit.cursor)
		this.orbit.update()
		this.camera.updateProjectionMatrix()
		this.camera.updateMatrixWorld()
	}

	private cameraUndo() {
		const eye = this.camera.position.clone(), target = this.orbit.target.clone(), fov = this.camera.fov
		return () => {
			this.camera.position.copy(eye)
			this.orbit.target.copy(target)
			this.camera.fov = fov
			this.syncCamera()
			return "Restored camera"
		}
	}

	private remember(undo: () => string) {
		this.history.push(undo)
		if (this.history.length > 24) this.history.shift()
	}

	private attach(mesh: THREE.Mesh) {
		this.scene.add(mesh)
		this.nodes.set(mesh.name, mesh)
		this.created.add(mesh)
		this.materials.add(mesh.material as THREE.Material)
		return "Added " + mesh.name + " at " + format(mesh.position.toArray())
	}

	private detach(mesh: THREE.Mesh) {
		mesh.removeFromParent()
		this.nodes.delete(mesh.name)
		this.created.delete(mesh)
		mesh.geometry.dispose()
		const material = mesh.material as THREE.Material
		this.materials.delete(material)
		material.dispose()
		return "Removed " + mesh.name
	}

	apply(edit: SceneEdit): string {
		switch (edit.op) {
			case "list": return [...this.nodes.keys()].join(" · ")
			case "undo": return this.history.pop()?.() ?? "No scene edits to undo."
			case "read": {
				const obj = this.find(edit.id)
				const { fields, kind } = this.describe(edit.id, obj)
				return [edit.id + " · " + kind, ...Object.entries(fields).map(([k, v]) => k + " = " + format(v)),
					...(obj.children.length ? ["Children · " + obj.children.map((o, i) => o.name || edit.id + "/" + i).join(" ")] : [])].join("\n")
			}
			case "create": {
				if (!/^[a-z][a-z0-9-]{0,39}$/.test(edit.id) || this.nodes.has(edit.id)) throw new Error("Choose a unique object ID.")
				if (this.created.size >= 32) throw new Error("Remove a created object before adding another.")
				if (!validColor(edit.color)) throw new Error("Invalid color.")
				const position = vector(edit.position, -this.extent, this.extent)
				const size = bounded(edit.size, 0.01, 24)
				const geometry = edit.shape === "box" ? new THREE.BoxGeometry(1, 1, 1)
					: edit.shape === "sphere" ? new THREE.SphereGeometry(0.5, 32, 16)
					: edit.shape === "ring" ? new THREE.TorusGeometry(0.46, 0.04, 10, 64)
					: edit.shape === "cone" ? new THREE.ConeGeometry(0.5, 1, 24) : null
				if (!geometry) throw new Error("Unknown geometry.")
				const mesh = new THREE.Mesh(geometry, new THREE.MeshToonMaterial({ color: edit.color, gradientMap: this.ramp ?? null }))
				mesh.name = edit.id
				mesh.position.set(...position)
				mesh.scale.setScalar(size)
				this.remember(() => this.detach(mesh))
				return this.attach(mesh)
			}
			case "remove": {
				const mesh = this.find(edit.id)
				if (!(mesh instanceof THREE.Mesh) || !this.created.has(mesh)) throw new Error("Only created objects can be removed. You can hide room objects.")
				this.remember(() => this.attach(mesh))
				return this.detach(mesh)
			}
			case "focus": {
				const obj = this.find(edit.id)
				const box = new THREE.Box3().setFromObject(obj)
				if (box.isEmpty()) throw new Error("This object has no visible geometry.")
				const undo = this.cameraUndo()
				const { center, radius } = box.getBoundingSphere(new THREE.Sphere())
				const eye = this.camera.position
				const direction = center.clone().sub(eye).setLength(this.orbit.getDistance())
				this.orbit.target.copy(eye).add(direction)
				this.syncCamera()
				// Frame the object from the allowed pose, including any off-centre margin.
				const { x, y, z } = center.clone().applyMatrix4(this.camera.matrixWorldInverse)
				const span = Math.max((Math.abs(x) + radius) / this.camera.aspect, Math.abs(y) + radius)
				this.camera.fov = degrees(2 * Math.atan2(1.15 * span * this.camera.zoom, -z))
				this.syncCamera()
				const ndc = center.project(this.camera)
				if (z >= 0 || Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) > 1) {
					undo()
					throw new Error("Outside this camera's range. Select a closer view with /view.")
				}
				this.remember(undo)
				return "Camera · " + edit.id + " · target " + format(this.orbit.target.toArray())
			}
			case "set": case "add": case "multiply": {
				const { id, field, op, value } = edit
				const obj = this.find(id)
				const previous = this.describe(id, obj).fields[field]
				const restore = obj === this.camera ? this.cameraUndo() : undefined
				const local = field === "position" && obj.parent ? obj.position.clone() : undefined
				const hidden = obj.userData.hiddenByAgent
				const transparent = field === "opacity" && obj instanceof THREE.Mesh ? obj.material.transparent : undefined
				const combine = (a: number, b: number) => op === "add" ? a + b : a * b
				const next = op === "set" ? value : Array.isArray(previous)
					? previous.map((n, i) => combine(n, Array.isArray(value) ? value[i] : Number(value))) as Vec3
					: combine(Number(previous), Number(value))
				this.write(obj, field, next)
				this.remember(() => {
					if (restore) return restore()
					if (local) obj.position.copy(local)
					else this.write(obj, field, previous)
					if (field === "visible") obj.userData.hiddenByAgent = hidden
					if (transparent !== undefined && obj instanceof THREE.Mesh) {
						obj.material.transparent = transparent
						obj.material.needsUpdate = true
					}
					return id + "." + field + " = " + format(this.describe(id, obj).fields[field])
				})
				return id + "." + field + " · " + format(previous) + " → " + format(this.describe(id, obj).fields[field])
			}
			default: throw new Error("Unknown scene operation.")
		}
	}

	dispose() {
		for (const mesh of this.created) this.detach(mesh)
		for (const material of this.materials) material.dispose()
	}
}
