import { Box3, MathUtils, Matrix4, Mesh, Quaternion, Ray, Vector3, type Object3D, type PerspectiveCamera } from "three"
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"

const IDLE_MS = 18_000
const CLEARANCE = 0.16

function shot(eye: [number, number, number], target: [number, number, number], fov: number) {
	return { eye: new Vector3(...eye), target: new Vector3(...target), fov }
}

const upperGallery = shot([-4.95, 11.6, 6.8], [0.2, 3.95, -6.3], 43)
// Through the right gallery, past the analysis desks, over the watch and back by the left crew.
const stops = [
	shot([7.3, 9.2, 0.8], [0, 4.0, -5.9], 42),
	shot([3.7, 3.65, 0.35], [0.1, 2.60, -2.95], 36),
	shot([5.2, 7.65, -5.2], [0, 5.98, -8.42], 43),
	shot([0.65, 9.45, -12.45], [0, 4.7, 3.85], 42),
	shot([-6.1, 5.15, -4.2], [-0.9, 2.75, -4.95], 43),
	shot([-6.75, 3.8, 5.7], [-0.3, 4.5, -5.15], 45),
	shot([-6.55, 2.22, 10.12], [-6.45, 1.12, 8.08], 46),
	upperGallery,
	shot([6.72, 3.24, 10.23], [6.48, 1.10, 8.25], 46),
]
type Shot = typeof stops[number]

export class CommandTour {
	private readonly listeners = new AbortController()
	private readonly pointers = new Set<number>()
	private readonly keys = new Set<string>()
	private touches = 0
	private blurred = false
	private uiOccupied = false
	private lastActivity = performance.now()
	private readonly ray = new Ray()
	private readonly hit = new Vector3()
	private readonly unpadded = new Box3()
	private readonly direction = new Vector3()
	private readonly rotation = new Quaternion()
	private blockers: Box3[] | null = null
	private leg: {
		destination: Shot; following: number; time: number; duration: number
		eye: Vector3; rotation: Quaternion; endRotation: Quaternion; distance: number; endDistance: number; fov: number
	} | null = null

	constructor(private readonly scene: Object3D, private readonly camera: PerspectiveCamera, private readonly controls: OrbitControls,
		private readonly motion: MediaQueryList) {
		const options = { passive: true, capture: true, signal: this.listeners.signal }
		for (const name of ["pointermove", "pointerdown", "pointerup", "pointercancel", "wheel", "click",
			"touchstart", "touchmove", "touchend", "touchcancel", "keydown", "keyup", "input", "focusin", "focusout", "toggle"]) {
			window.addEventListener(name, this.onInput, options)
		}
		window.addEventListener("blur", this.onWindowBlur, { signal: options.signal })
		window.addEventListener("focus", this.onWindowFocus, { signal: options.signal })
		document.addEventListener("visibilitychange", this.onVisibility, { signal: options.signal })
		motion.addEventListener("change", this.interrupt, { signal: options.signal })
	}

	interrupt = () => {
		this.lastActivity = performance.now()
		this.leg = null
	}

	private onInput = (event: Event) => {
		if (event instanceof PointerEvent) {
			if (event.type === "pointerdown") this.pointers.add(event.pointerId)
			else if (event.type === "pointerup" || event.type === "pointercancel") this.pointers.delete(event.pointerId)
		} else if (event instanceof KeyboardEvent) {
			if (event.type === "keydown") this.keys.add(event.code || event.key)
			else this.keys.delete(event.code || event.key)
		} else if ("touches" in event) this.touches = (event as TouchEvent).touches.length
		this.interrupt()
	}

	private onWindowBlur = () => {
		this.blurred = true
		this.pointers.clear()
		this.keys.clear()
		this.touches = 0
		this.interrupt()
	}
	private onWindowFocus = () => {
		this.blurred = false
		this.interrupt()
	}
	private onVisibility = () => {
		if (document.hidden) this.onWindowBlur()
		else this.onWindowFocus()
	}

	// Cache world-space mesh bounds only when a tour is actually requested. The roomy
	// margins also cover moving crew at the desks. Never steer across the projection planes.
	private collectBlockers(): Box3[] {
		const boxes: Box3[] = []
		this.scene.updateMatrixWorld(true)
		this.scene.traverse(part => {
			if (!(part instanceof Mesh)) return
			const geometry = part.geometry
			if (!geometry.boundingBox) geometry.computeBoundingBox()
			if (geometry.boundingBox) boxes.push(geometry.boundingBox.clone().applyMatrix4(part.matrixWorld).expandByScalar(CLEARANCE))
		})
		return boxes
	}

	private clear(from: Vector3, to: Vector3): boolean {
		this.blockers ??= this.collectBlockers()
		const length = from.distanceToSquared(to)
		this.ray.set(from, this.direction.subVectors(to, from).normalize())
		return !this.blockers.some(box => {
			// An operator can leave the camera against a wall. Allow it to retreat
			// from the clearance margin, while checking against the actual wall.
			const solid = box.containsPoint(from) ? this.unpadded.copy(box).expandByScalar(-CLEARANCE) : box
			if (solid.containsPoint(from)) return solid.containsPoint(to)
			return this.ray.intersectBox(solid, this.hit) && from.distanceToSquared(this.hit) <= length
		})
	}

	private nearestVisible(from: Vector3): number {
		let best = -1
		let distance = Infinity
		for (const [index, stop] of stops.entries()) {
			const d = from.distanceToSquared(stop.eye)
			if (d < distance && this.clear(from, stop.eye)) {
				best = index
				distance = d
			}
		}
		return best
	}

	private begin(destination: Shot, following: number) {
		const { camera, controls } = this
		const endRotation = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(destination.eye, destination.target, camera.up))
		this.leg = {
			destination, following, time: 0,
			duration: Math.max(7, camera.position.distanceTo(destination.eye) * 0.67, camera.quaternion.angleTo(endRotation) * 3.2),
			eye: camera.position.clone(), rotation: camera.quaternion.clone(), endRotation,
			distance: camera.position.distanceTo(controls.target),
			endDistance: MathUtils.clamp(destination.eye.distanceTo(destination.target), controls.minDistance, controls.maxDistance),
			fov: camera.fov,
		}
	}

	private join() {
		const eye = this.camera.position
		const nearest = this.nearestVisible(eye)
		if (nearest >= 0) {
			const index = eye.distanceToSquared(stops[nearest].eye) < 0.09 ? (nearest + 1) % stops.length : nearest
			if (this.clear(eye, stops[index].eye)) {
				this.begin(stops[index], (index + 1) % stops.length)
				return
			}
		}
		// Approach the upper gallery over the actual wall crest. From tight against its
		// outer face, first lean away from the lip as the camera rises.
		const top = this.blockers?.reduce((height, box) => Math.max(height, box.max.y), eye.y) ?? eye.y
		const overhead = eye.clone().lerp(upperGallery.eye, 0.5).setY(top + 1.5)
		const outside = new Vector3(eye.x, 0, eye.z).normalize().add(eye).setY(overhead.y)
		for (const exit of [overhead, outside,
			new Vector3(7.4, eye.y, eye.z), new Vector3(-7.4, eye.y, eye.z)]) {
			if (!this.clear(eye, exit)) continue
			const next = this.nearestVisible(exit)
			if (next >= 0) {
				this.begin({ eye: exit, target: this.controls.target.clone(), fov: this.camera.fov }, next)
				return
			}
		}
		this.interrupt()
	}

	update(now: number, elapsed: number) {
		if (this.motion.matches || this.blurred || document.hidden || this.pointers.size || this.keys.size || this.touches) {
			this.lastActivity = now
			this.leg = null
			return
		}
		if (!this.uiOccupied && now - this.lastActivity < IDLE_MS) return
		this.uiOccupied = Boolean(document.activeElement?.closest("#terminal"))
		if (this.uiOccupied) {
			this.lastActivity = now
			this.leg = null
			return
		}
		if (now - this.lastActivity < IDLE_MS) return
		if (!this.leg) this.join()
		const leg = this.leg
		if (!leg) return
		leg.time += Math.min(elapsed, 0.25)
		const t = MathUtils.smootherstep(leg.time / leg.duration, 0, 1)
		this.camera.position.lerpVectors(leg.eye, leg.destination.eye, t)
		this.rotation.slerpQuaternions(leg.rotation, leg.endRotation, t)
		this.direction.set(0, 0, -1).applyQuaternion(this.rotation)
		this.controls.target.copy(this.camera.position).addScaledVector(this.direction, MathUtils.lerp(leg.distance, leg.endDistance, t))
		this.camera.fov = MathUtils.lerp(leg.fov, leg.destination.fov, t)
		this.camera.updateProjectionMatrix()
		if (leg.time >= leg.duration) {
			const next = leg.following
			if (this.clear(this.camera.position, stops[next].eye)) this.begin(stops[next], (next + 1) % stops.length)
			else this.leg = null
		}
	}

	dispose() {
		this.listeners.abort()
	}
}
