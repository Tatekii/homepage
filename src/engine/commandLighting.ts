import * as THREE from "three"
import type { LightingMode } from "./CommandStage"

interface PerimeterWalls {
	leftWall: THREE.Group
	rightWall: THREE.Group
	rearWall: THREE.Group
	frontWall: THREE.Group
}

// Fixed architectural lighting. The galleries open on the camera side of the cutaway.
export class CommandLighting {
	private readonly ambient = new THREE.HemisphereLight(0x8b9ecc, 0x282032, 0.78)
	private readonly key = new THREE.DirectionalLight(0xf3dcce, 1.86)

	get mode(): LightingMode {
		return this.key.intensity > 1.86 ? "work" : this.key.intensity < 1.86 ? "dim" : "normal"
	}

	setMode(mode: LightingMode): void {
		this.ambient.intensity = mode === "work" ? 1.12 : mode === "dim" ? 0.32 : 0.78
		this.key.intensity = mode === "work" ? 2.48 : mode === "dim" ? 0.70 : 1.86
	}

	constructor(scene: THREE.Scene, private readonly walls: PerimeterWalls) {
		this.ambient.name = "ambient-light"
		scene.add(this.ambient)
		const key = this.key
		key.name = "key-light"
		key.position.set(7, 13, 6)
		key.castShadow = true
		key.shadow.mapSize.set(1024, 1024)
		Object.assign(key.shadow.camera, { left: -18, right: 18, top: 17, bottom: -17, near: 0.1, far: 45 })
		key.shadow.camera.updateProjectionMatrix()
		key.shadow.normalBias = 0.025
		const rim = new THREE.DirectionalLight(0x8199f5, 0.96)
		rim.name = "rim-light"
		rim.position.set(5, 7, -12)
		scene.add(key, rim)

		const glow = document.createElement("canvas")
		glow.width = glow.height = 128
		const ctx = glow.getContext("2d")!
		const gradient = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
		gradient.addColorStop(0, "rgba(255,255,255,0.86)")
		gradient.addColorStop(0.28, "rgba(255,255,255,0.4)")
		gradient.addColorStop(0.64, "rgba(255,255,255,0.12)")
		gradient.addColorStop(1, "rgba(255,255,255,0)")
		ctx.fillStyle = gradient
		ctx.fillRect(0, 0, 128, 128)
		const texture = new THREE.CanvasTexture(glow)
		const quad = new THREE.PlaneGeometry(1, 1)
		const strip = new THREE.BoxGeometry(1, 1, 1)
		const wallGlow = new THREE.MeshBasicMaterial({ map: texture, color: 0x7899ef, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.42, depthWrite: false })
		for (const side of [-1, 1]) {
			const reflected = new THREE.Mesh(quad, wallGlow)
			reflected.rotation.x = -Math.PI / 2
			reflected.scale.set(5.6, 20, 1)
			reflected.position.set(side * 6.18, -0.49, 0)
			scene.add(reflected)
		}
		const shadows = new THREE.Mesh(new THREE.PlaneGeometry(25, 34), new THREE.ShadowMaterial({ opacity: 0.36 }))
		shadows.rotation.x = -Math.PI / 2
		shadows.position.y = -0.515
		shadows.receiveShadow = true
		scene.add(shadows)

		// Spill from the bridge chart glass. The vice consoles carry their own lit instruments.
		const diffuser = new THREE.Mesh(strip, new THREE.MeshBasicMaterial({ color: 0x8ab6cd }))
		diffuser.scale.set(1.86, 0.025, 0.04)
		diffuser.position.set(0, 5.85, -7.91)
		const pool = new THREE.MeshBasicMaterial({ color: 0x8ab6cd, map: texture, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false })
		const spill = new THREE.Mesh(quad, pool)
		spill.rotation.x = -Math.PI / 2
		spill.position.set(0, 5.74, -8.12)
		spill.scale.set(1.86 * 1.6, 2.2, 1)
		const light = new THREE.PointLight(0x8ab6cd, 1, 4.2, 2)
		light.name = "chart-light"
		light.position.set(0, 6.39, -8.60)
		scene.add(diffuser, spill, light)
	}

	updateCutaway(cameraX: number, cameraZ = 0): void {
		const { leftWall, rightWall, rearWall, frontWall } = this.walls
		leftWall.visible = !leftWall.userData.hiddenByAgent && cameraX > leftWall.position.x
		rightWall.visible = !rightWall.userData.hiddenByAgent && cameraX < rightWall.position.x
		rearWall.visible = !rearWall.userData.hiddenByAgent && cameraZ > rearWall.position.z
		frontWall.visible = !frontWall.userData.hiddenByAgent && cameraZ < frontWall.position.z
	}
}
