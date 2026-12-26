import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { CommandView } from "./commandViews"

const { clamp, degToRad, radToDeg } = THREE.MathUtils
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

export class CameraControls extends OrbitControls<THREE.PerspectiveCamera> {
	private readonly anchor = new THREE.Spherical()
	private readonly offset = new THREE.Vector3()
	private readonly pose = new THREE.Spherical()
	private readonly eye = new THREE.Vector3()
	private readonly panStart = new THREE.Vector3()
	private readonly eyeStart = new THREE.Vector3()
	private view?: CommandView
	private minFov = 8

	setView(view: CommandView) {
		// Drain residual drag before switching to the next shot.
		this.enableDamping = false
		super.update()
		this.enableDamping = true
		this.dampingFactor = 0.2
		this.view = view
		const [, pitch, pan, travel] = view.range
		this.target.set(...view.target)
		this.cursor.copy(this.target)
		this.maxTargetRadius = view.look ? Infinity : pan
		this.eye.set(...view.eye)
		this.object.position.copy(this.eye)
		this.anchor.setFromVector3(this.offset.subVectors(this.object.position, this.target))
		this.panSpeed = Math.min(1, 4 * pan / this.anchor.radius)
		this.minPolarAngle = Math.max(0.01, this.anchor.phi - degToRad(pitch))
		this.maxPolarAngle = Math.min(Math.PI - 0.01, this.anchor.phi + degToRad(pitch))
		if (view.minHeight !== undefined) {
			// Budget for panning and depth edits at the lowest point on the orbit.
			const rise = view.minHeight + pan - this.target.y
			const radius = this.anchor.radius - Math.sign(rise) * travel
			this.maxPolarAngle = Math.min(this.maxPolarAngle, Math.acos(clamp(rise / radius, -1, 1)))
		}
		this.minDistance = 0.001
		this.maxDistance = 1000
		this.minFov = Math.max(8, view.fov / 4)
		this.object.fov = view.fov
		this.object.updateProjectionMatrix()
		this.setSensitivity()
		this.update()
	}

	resize(aspect: number) {
		if (!this.view) return
		const reference = this.view.aspect
		const maxAspect = this.view.fov >= 80 ? 1.3 : Math.max(2, reference)
		this.object.aspect = aspect
		this.object.zoom = Math.max(0.72, aspect / maxAspect, Math.min(1, aspect / reference))
		this.object.updateProjectionMatrix()
		this.setSensitivity()
	}

	// Match drag speed to the angle visible through the lens.
	private setSensitivity() {
		this.rotateSpeed = this.view?.look ? clamp(this.object.fov / (180 * this.object.zoom), 0.07, 0.65)
			: clamp(this.object.fov / 90, 0.21, 0.7)
	}

	override getAzimuthalAngle() {
		const { x, z } = this.object.position
		return Math.atan2(x - this.target.x, z - this.target.z)
	}

	orbitBy(degrees: number) {
		if (!this.view) return 0
		const damped = this.enableDamping
		this.enableDamping = false
		this.update()
		const limit = this.view.range[0]
		const sign = this.view.look ? -1 : 1
		const start = sign * radToDeg(angleDelta(this.getAzimuthalAngle(), this.anchor.theta))
		const turn = limit >= 180 ? degrees : clamp(start + degrees, -limit, limit) - start
		this.rotateLeft(-sign * degToRad(turn))
		this.enableDamping = damped
		return turn
	}

	override update(deltaTime?: number | null) {
		if (!this.view) return super.update(deltaTime)
		const camera = this.object
		this.panStart.copy(this.target)
		this.eyeStart.copy(camera.position)
		const radius = this.getDistance()
		const changed = super.update(deltaTime)
		const [yaw, , pan, travel, widen = 1.5] = this.view.range
		const pose = this.pose.setFromVector3(this.offset.subVectors(camera.position, this.target))
		const ratio = pose.radius / radius
		const limit = degToRad(yaw)
		const turn = angleDelta(pose.theta, this.anchor.theta)
		if (!Number.isFinite(pose.radius)) pose.copy(this.anchor)
		else pose.theta = this.anchor.theta + clamp(turn, -limit, limit)

		if (this.view.look) {
			// Only panning moves the target in OrbitControls. Apply that translation
			// to the eye and let the sight line turn independently of nearby geometry.
			camera.position.subVectors(this.target, this.panStart).add(this.eyeStart)
			camera.position.sub(this.eye).clampLength(0, pan)
			camera.position.y = clamp(camera.position.y, -travel, travel)
			camera.position.add(this.eye)
			pose.radius = this.anchor.radius
			this.target.copy(camera.position).sub(this.offset.setFromSpherical(pose))
		} else {
			pose.radius = clamp(radius, this.anchor.radius - travel, this.anchor.radius + travel)
			camera.position.copy(this.offset.setFromSpherical(pose)).add(this.target)
		}
		camera.lookAt(this.target)

		// Pinch and wheel change the lens without crossing a seat or a wall.
		let fov = camera.fov
		if (Number.isFinite(ratio) && Math.abs(ratio - 1) > 1e-8)
			fov = radToDeg(2 * Math.atan(Math.tan(degToRad(fov / 2)) * ratio))
		fov = clamp(fov, this.minFov, Math.min(98, this.view.fov * widen))
		if (fov !== camera.fov) {
			camera.fov = fov
			camera.updateProjectionMatrix()
		}
		this.setSensitivity()
		return changed
	}
}
