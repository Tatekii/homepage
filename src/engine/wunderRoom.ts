import * as THREE from "three"
import { CommandCrew } from "./commandCrew"
import type { CommandDisplays } from "./commandDisplays"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import type { LightingMode } from "./CommandStage"
import { MAGI_ROLES, createMagiIndicator, getMagiStates } from "./magiIndicators"
import { buildWunderHorizon } from "./wunderHorizon"
import { buildWunderPod } from "./wunderPods"
import { buildArm, buildSpine, seatPlan } from "./wunderRig"
import { buildBulkhead, buildSocket, buildCanopy, buildLens, buildWatchDeck } from "./wunderHull"
import { FlightDisplay } from "./wunderDisplay"

class FlightLighting {
	private readonly sky = new THREE.HemisphereLight(0xbfe2ff, 0xbc6965, 0.79)
	private readonly sun = new THREE.DirectionalLight(0xffedc9, 1.55)

	constructor(scene: THREE.Scene) {
		this.sky.name = "ambient-light"
		const sun = this.sun
		sun.name = "key-light"
		sun.position.set(8, 13, -11)
		sun.castShadow = true
		sun.shadow.mapSize.set(1536, 1536)
		Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.1, far: 38 })
		sun.shadow.camera.updateProjectionMatrix()
		sun.shadow.normalBias = 0.012
		const rim = new THREE.DirectionalLight(0x8ac9d6, 0.47)
		rim.name = "rim-light"
		rim.position.set(-4, 4, 10)
		scene.add(this.sky, sun, rim)
	}

	get mode(): LightingMode {
		return this.sun.intensity === 1.55 ? "normal" : this.sun.intensity < 1.55 ? "dim" : "work"
	}

	setMode(mode: LightingMode) {
		this.sky.intensity = mode === "work" ? 1.55 : mode === "dim" ? 0.54 : 0.79
		this.sun.intensity = mode === "work" ? 3 : mode === "dim" ? 0.79 : 1.55
	}
}

export class WunderRoom {
	readonly scene = new THREE.Scene()
	readonly lift = null
	readonly crew: CommandCrew
	readonly lighting = new FlightLighting(this.scene)
	private readonly indicators
	private readonly flight
	private readonly horizon = buildWunderHorizon()
	private readonly lens = buildLens()
	readonly holograms

	constructor(displays: CommandDisplays, ramp: THREE.DataTexture) {
		this.scene.fog = new THREE.FogExp2(0x7b86a0, 0.012)
		this.scene.add(this.horizon, this.lens, buildBulkhead(displays, ramp), buildSocket(ramp), buildCanopy(ramp))
		this.crew = new CommandCrew(ramp, "flight")
		this.indicators = MAGI_ROLES.map(role => createMagiIndicator(displays.stations[role]))
		const bridge = new THREE.Group()
		bridge.name = "bridge"
		bridge.add(buildSpine(ramp), buildWatchDeck(ramp))
		for (const [index, [x, y, z, yaw]] of seatPlan.entries()) {
			const pod = buildWunderPod(index + 1, this.crew, displays, ramp, this.indicators[index % 3])
			pod.position.set(x, y, z)
			pod.rotation.y = yaw
			bridge.add(buildArm(index, ramp), pod)
		}
		this.scene.add(bridge)
		this.flight = new FlightDisplay(this.scene, displays)
		this.holograms = this.flight.layers
	}

	updateTrace(snap: TraceSnapshot) {
		this.flight.update(snap)
		this.lens.material.uniforms.load.value = snap.running ? 1 : 0
		const states = getMagiStates(snap)
		this.indicators.forEach((indicator, i) => indicator.setState(states[MAGI_ROLES[i]]))
	}

	updateTime(seconds: number, animate: boolean, dt: number) {
		// Travel in km. Use the active frame delta so pausing or switching rooms never teleports the ship.
		if (animate) this.horizon.material.uniforms.travel.value += dt * 0.24
		const mode = this.lighting.mode
		this.lens.material.uniforms.tactical.value = mode === "work" ? 0 : mode === "dim" ? 0.8 : 0.6
		this.flight.refresh()
		this.indicators.forEach((indicator, i) => indicator.setTime(seconds + i * 0.73, animate))
	}

	dispose() {
		this.crew.dispose()
		for (const indicator of this.indicators) indicator.dispose()
		this.flight.dispose()
	}
}
