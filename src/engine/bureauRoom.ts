import * as THREE from "three"
import type { TraceSnapshot } from "../agent/AgentSimulator"
import { buildArchives, buildChairs } from "./bureauArchive"
import { BureauTerminals } from "./bureauTerminals"
import { buildHall, buildCorridor } from "./bureauHall"
import { BureauLighting, polishedFloor } from "./bureauLight"
import { buildMail, buildPlinth, updateDispatch } from "./bureauMail"
import { finishes } from "./bureauMaterials"
import { buildStaff } from "./bureauStaff"
import { BureauFilm } from "./bureauFilm"
import { buildTelephone } from "./telephone"

// Both scattered files and airborne pages use the same printed stock.
function forms() {
	const canvas = document.createElement("canvas")
	canvas.width = 160
	canvas.height = 216
	const ctx = canvas.getContext("2d")!
	ctx.fillStyle = "#fffaf0"
	ctx.fillRect(0, 0, 160, 216)
	ctx.fillStyle = "#36312d"
	ctx.font = "bold 10px monospace"
	ctx.fillText("DISPATCH   /   04", 15, 25)
	ctx.fillRect(15, 31, 130, 2)
	for (let i = 0; i < 17; i++) {
		if (i === 6 || i === 14) continue
		ctx.fillRect(15, 44 + 8 * i, 75 + (i * 21) % 51, i % 7 === 2 ? 6 : 2)
	}
	ctx.translate(101, 184)
	ctx.rotate(-.1)
	ctx.strokeStyle = ctx.fillStyle = "#ac3026"
	ctx.strokeRect(-4, -11, 49, 16)
	ctx.fillText("REVIEW", 2, 1)
	const map = new THREE.CanvasTexture(canvas)
	map.colorSpace = THREE.SRGBColorSpace
	const material = new THREE.MeshPhongMaterial({ map, side: THREE.DoubleSide, shininess: 5 })
	material.addEventListener("dispose", () => map.dispose())
	const sheet = new THREE.PlaneGeometry(.215, .3, 5, 1).rotateX(-Math.PI / 2)
	const points = sheet.attributes.position
	for (let i = 0; i < points.count; i++) points.setY(i, .014 * Math.pow(points.getX(i) / .108, 4))
	sheet.computeVertexNormals()
	return new THREE.InstancedMesh(sheet, material, 37)
}

export class BureauRoom {
	readonly scene = new THREE.Scene()
	readonly film = new BureauFilm()
	readonly lighting = new BureauLighting(this.scene)
	readonly lift = null
	readonly crew = null
	private readonly line = buildTelephone()
	readonly phone = this.line.phone
	private readonly floor = polishedFloor()
	readonly terminals = new BureauTerminals()
	private readonly indicators: THREE.InstancedMesh
	readonly holograms = this.terminals.screens
	private readonly suspended: THREE.Mesh[] = []
	private readonly papers = forms()
	private readonly page = new THREE.Matrix4()
	private readonly spin = new THREE.Matrix4()
	private busy = false
	private fault = false
	private time = 0
	private last = 0

	constructor() {
		const paint = finishes()
		const scene = this.scene
		scene.background = new THREE.Color(0x110f15)
		scene.fog = new THREE.FogExp2(0x282333, 0.021)
		const surface = this.floor.material as THREE.ShaderMaterial
		surface.uniforms.light = this.lighting.floorLight
		const { tubes, indicators } = buildMail(paint)
		this.indicators = indicators
		scene.add(buildHall(paint), buildCorridor(paint), this.floor, tubes, buildArchives(paint), buildChairs(paint), buildPlinth(paint))
		scene.add(this.phone)
		for (const [i, { desk }] of this.terminals.desks.entries()) {
			desk.position.set(i % 2 ? 3.43 : -3.43, 0, i < 2 ? 6.31 : 2.42)
			scene.add(desk)
		}

		const loose = new THREE.InstancedMesh(this.papers.geometry, this.papers.material, 74)
		loose.name = "files"
		loose.receiveShadow = true
		loose.count = 0
		const page = new THREE.Object3D()
		const random = THREE.MathUtils.seededRandom
		random(157)
		for (let i = 0; i < 74; i++) {
			const x = (random() - 0.5) * 8.8, z = random() * 12.7 - 3.52
			if (Math.abs(x) > 2.24 && [6.31, 2.42].some(pos => Math.abs(pos - z) < 0.65)) continue
			page.position.set(x, .003 + .00014 * i, z)
			page.rotation.set(0, random() * Math.PI, 0)
			page.updateMatrix()
			loose.setMatrixAt(loose.count, page.matrix)
			loose.setColorAt(loose.count++, new THREE.Color(i % 6 ? 0xd5ceba : 0xc6945a))
		}
		this.papers.name = "correspondence"
		this.papers.receiveShadow = true
		this.papers.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
		for (let i = 0; i < this.papers.count; i++) {
			const radius = .67 + random() * .99
			page.position.set(Math.sin(i * 2.4) * radius, random() * 5.7 - 2.59, Math.cos(i * 2.4) * radius)
			page.rotation.set(random() * 3, random() * 5, random() * 4)
			page.updateMatrix()
			this.papers.setMatrixAt(i, page.matrix)
			this.papers.setColorAt(i, new THREE.Color(i % 9 ? 0xe1d6b9 : 0x79422d))
		}
		this.papers.position.set(0, 4.67, -3.12)
		scene.add(loose, this.papers)
		for (const [i, [x, y, z, yaw]] of [[-2.19, 6.13, -8.65, 1.14], [0.52, 6.49, -9.1, -0.34],
			[2.74, 5.94, -8.32, -1.07], [-0.96, 1.65, -12.24, 2.5]].entries()) {
			const person = buildStaff(i)
			person.name = "agent-" + (i + 1)
			person.position.set(x, y, z)
			person.rotation.set(-0.076, yaw, (i - 1.52) * 0.106)
			this.suspended.push(person)
			scene.add(person)
		}
	}

	updateTrace(snap: TraceSnapshot) {
		const { gate } = snap
		this.busy = snap.running || snap.replaying || gate.model.phase === "loading" || gate.sandbox === "checking"
		const latest = snap.events.at(-1)
		this.fault = gate.model.phase === "error" || gate.sandbox === "error" || !!latest?.isError || latest?.status === "error"
		updateDispatch(this.indicators, snap, this.fault ? 0xff3212 : this.busy ? 0xffb44c : 0xff6d32)
	}

	updateTime(seconds: number, animate: boolean) {
		const dt = animate && this.last ? Math.min(0.08, seconds - this.last) : 0
		this.last = seconds
		this.time += dt
		const t = this.time
		this.lighting.pulse(this.busy, this.fault, t)
		this.line.lamp.color.setHex(this.busy && (!animate || Math.sin(t * 9) > 0) ? 0xffd166 : this.fault ? 0xff2307 : 0x660808)
		this.line.receiver.rotation.z = this.busy && animate ? Math.sin(t * 53) * 0.012 : 0
		this.terminals.updateLamps(this.busy, this.fault, t)
		for (const [i, person] of this.suspended.entries()) {
			person.position.y += dt * Math.sin(t * 0.72 + i * 1.32) * 0.057
			person.rotation.y += dt * Math.cos(t * 0.33 + i) * 0.03
		}
		if (!dt) return
		this.papers.rotation.y += dt * (this.busy ? 0.22 : 0.039)
		for (let i = 0; i < this.papers.count; i++) {
			this.papers.getMatrixAt(i, this.page)
			this.papers.setMatrixAt(i, this.page.multiply(this.spin.makeRotationX(dt * (i % 2 ? 0.34 : -0.22))))
		}
		this.papers.instanceMatrix.needsUpdate = true
	}

	dispose() {
		this.film.dispose()
		this.lighting.dispose()
		this.floor.getRenderTarget().dispose()
		this.terminals.dispose()
	}
}
