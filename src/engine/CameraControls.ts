import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import type { CommandView } from "./commandViews"

const { clamp, degToRad, radToDeg } = THREE.MathUtils
export const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

export class CameraControls extends OrbitControls<THREE.PerspectiveCamera> {
	private readonly anchor = new THREE.Spherical()
	private readonly offset = new THREE.Vector3()
	private readonly pose = new THREE.Spherical()
	private view?: CommandView
	private minFov = 8

	setView(view: CommandView) {
		// Drain residual drag before switching to the next shot.
		this.enableDamping = false
		super.update()
		this.enableDamping = true
		this.dampingFactor = 0.08
		this.view = view
		const [yaw, pitch, pan] = view.range
		this.target.set(...view.target)
		this.cursor.copy(this.target)
		this.maxTargetRadius = pan
		this.object.position.set(...view.eye)
		this.anchor.setFromVector3(this.offset.subVectors(this.object.position, this.target))
		this.rotateSpeed = clamp(yaw / 55, 0.08, 1)
		this.minPolarAngle = Math.max(0.01, this.anchor.phi - degToRad(pitch))
		this.maxPolarAngle = Math.min(Math.PI - 0.01, this.anchor.phi + degToRad(pitch))
		// Keep the intermediate dolly finite even for extreme wheel or pinch input.
		this.minDistance = 0.001
		this.maxDistance = 1000
		// Keep the subject in frame on close-ups between a seat and its displays.
		this.minFov = Math.max(8, view.fov / clamp(1 + this.anchor.radius / 2, 1.5, 4))
		this.object.fov = view.fov
		this.object.updateProjectionMatrix()
		this.update()
	}

	resize(aspect: number) {
		if (!this.view) return
		// Bound both axes so extreme aspect ratios cannot reveal the edges of a set.
		const reference = this.view.aspect
		const maxAspect = this.view.fov >= 80 ? 1.3 : Math.max(2, reference)
		this.object.aspect = aspect
		this.object.zoom = Math.max(0.72, aspect / maxAspect, Math.min(1, aspect / reference))
		this.object.updateProjectionMatrix()
	}

	override getAzimuthalAngle() {
		const { x, z } = this.object.position
		return Math.atan2(x - this.target.x, z - this.target.z)
	}

	// Clamp a requested turn before OrbitControls wraps it around the ±π seam.
	orbitBy(degrees: number) {
		if (!this.view) return 0
		const damped = this.enableDamping
		this.enableDamping = false
		this.update()
		const limit = this.view.range[0]
		const start = radToDeg(angleDelta(this.getAzimuthalAngle(), this.anchor.theta))
		const turn = clamp(start + degrees, -limit, limit) - start
		this.rotateLeft(-degToRad(turn))
		this.enableDamping = damped
		return turn
	}

	// Wheel, pinch and drag all call update directly. Convert dolly to optical
	// zoom here so the eye stays clear of seats and walls, even between frames.
	override update(deltaTime?: number | null) {
		if (!this.view) return super.update(deltaTime)
		const radius = this.getDistance()
		const changed = super.update(deltaTime)
		const camera = this.object
		const [yaw, , , travel, widen = 1.23] = this.view.range
		const pose = this.pose.setFromVector3(this.offset.subVectors(camera.position, this.target))
		const ratio = pose.radius / radius
		const limit = degToRad(yaw)
		// Reverse views straddle ±π. Clamp the shortest angle relative to this shot.
		const turn = angleDelta(pose.theta, this.anchor.theta)
		const distance = clamp(radius, this.anchor.radius - travel, this.anchor.radius + travel)
		if (!Number.isFinite(pose.radius) || Math.abs(turn) > limit || Math.abs(pose.radius - distance) > 1e-8) {
			if (!Number.isFinite(pose.radius)) pose.copy(this.anchor)
			else pose.theta = this.anchor.theta + clamp(turn, -limit, limit)
			pose.radius = distance
			camera.position.copy(this.offset.setFromSpherical(pose)).add(this.target)
			camera.lookAt(this.target)
		}

		let fov = camera.fov
		if (Number.isFinite(ratio) && Math.abs(ratio - 1) > 1e-8)
			fov = radToDeg(2 * Math.atan(Math.tan(degToRad(fov / 2)) * ratio))
		fov = clamp(fov, this.minFov, Math.min(98, this.view.fov * widen))
		if (fov !== camera.fov) {
			camera.fov = fov
			camera.updateProjectionMatrix()
		}
		return changed
	}
}
