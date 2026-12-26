import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import type { LoopPhase } from "../thread/ThreadGraph"
import { CREW_GROUPS, type CrewGroup, type CrewReading, type CrewTask } from "./CommandStage"
import { Workshop, type Finishes } from "./bureauMaterials"
import { profile } from "./bureauStaff"

export const fieldTeamNames = {
	all: "All field teams", watch: "Checkpoint guard", chart: "Survey team", service: "Patrol", console: "Operators",
}

const ink = 0x171c20, webbing = 0x46463e, slate = 0x3d454b, brass = 0xf6b93f, tape = 0xffedbd
const oval = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 12, 8).scale(x, y, z)

function chair(shop: Workshop) {
	for (const s of [-1, 1]) {
		for (const z of [-.2, .2]) shop.rod([s * .223, .012, z], [s * .2, .42, z * .8], .017, webbing)
		shop.rod([s * .2, .36, -.15], [s * .2, .9, -.24], .015, webbing)
		shop.rod([s * .2, .37, -.17], [s * .2, .37, .18], .018, ink)
	}
	shop.add(new RoundedBoxGeometry(.486, .086, .44, 2, .034).translate(0, .387, 0), 0x544639, "enamel")
	shop.add(new RoundedBoxGeometry(.486, .273, .065, 2, .032).rotateX(-.12).translate(0, .79, -.236), 0x544639, "enamel")
	return shop.finish("")
}

// Each rigid joint shares one vertex-coloured draw. Local forward is +Z, in metres.
function fieldAgent(paint: Finishes, duty: CrewGroup, fitted: boolean, skin: number, coat: number) {
	const seated = duty === "console", helmet = duty === "watch" || duty === "service"
	const shoulder = fitted ? .186 : .211
	const shop = new Workshop(paint)
	const part = (parent: THREE.Object3D, x: number, y: number, z: number) => {
		const joint = shop.finish("")
		// The street caches the static sun map. Moving bodies have their own contact shadow.
		for (const mesh of joint.children) mesh.castShadow = false
		joint.position.set(x, y, z)
		parent.add(joint)
		return joint
	}
	const post = new THREE.Group(), body = new THREE.Group()
	post.add(body)
	if (seated) body.add(chair(shop))
	const hip = seated ? .52 : .96
	shop.add(profile([-.087, .115, .094], [-.045, .167, .121], [.108, .156, .112]), slate, "enamel")
	shop.add(profile([.064, .177, .134], [.121, .174, .128]), ink, "enamel")
	shop.box([0, .09, .131], [.09, .05, .016], 0x777365)
	shop.add(profile([.114, .168, .119], [.188, .16, .121], [.41, shoulder, .138], [.537, shoulder + .015, .12],
		[.59, shoulder - .026, .09], [.617, .085, .076]), coat, "enamel")
	shop.add(profile([.565, .092, .081], [.644, .079, .075]), webbing, "enamel")
	shop.add(profile([.613, .057, .057], [.708, .058, .061, 0, .017]), skin, "enamel")
	// Field vest, reflective yoke, webbing, shoulder radio and pass.
	if (!seated) {
		shop.add(profile([.155, .182, .145], [.43, shoulder + .005, .162], [.5, shoulder, .146]), slate, "enamel")
		shop.box([0, .385, -.145], [.263, .18, .055], webbing)
		shop.box([0, .416, -.174], [.254, .042, .005], brass)
		shop.box([0, .366, -.174], [.254, .014, .005], tape)
		shop.box([0, .24, -.137], [.287, .085, .059], ink)
	}
	for (const side of [-1, 1]) {
		shop.box([side * .12, .508, 0], [.049, .173, .23], webbing, "enamel", [0, 0, side * .11])
		if (seated) shop.box([side * .086, .346, -.111], [.038, .346, .025], webbing, "enamel", [.055, 0, -side * .218])
		shop.box([side * .115, .437, .115], [.051, .088, .052], ink)
		shop.box([side * .165, .09, .012], [.059, .119, .103], webbing)
		if (!seated) {
			shop.box([side * .081, .264, .144], [.135, .139, .065], webbing)
			shop.box([side * .081, .304, .18], [.131, .044, .012], ink)
		}
	}
	if (seated) shop.box([0, .184, -.115], [.153, .078, .034], ink)
	shop.box([.096, .48, .146], [.079, .092, .054], ink)
	for (let i = 0; i < 4; i++) shop.box([.096, .461+i * .012, .174], [.053, .004, .003], 0x696960)
	shop.box([-.077, .432, .158], [.066, .097, .009], tape)
	shop.box([-.077, .464, .164], [.064, .015, .003], 0xb34a26)
	shop.box([-.088, .427, .164], [.032, .035, .003], slate)
	const torso = part(body, 0, hip, 0)

	const hair = fitted ? 0x452a1d : 0x211c19
	shop.add(profile([-.107, .034, .051, 0, .046], [-.074, .066, .079, 0, .022],
		[.01, .084, .102], [.076, .079, .095], [.113, .048, .055]), skin, "enamel")
	shop.add(oval(.016, .029, .023).translate(0, -.02, .098), skin, "enamel")
	shop.add(oval(.091, .086, .115).translate(0, .052, -.01), hair, "enamel")
	shop.add(oval(.082, .081, .06).translate(0, -.008, -.052), hair, "enamel")
	if (fitted) shop.add(oval(.068, .067, .076).translate(0, -.036, -.136), hair, "enamel")
	shop.box([0, -.059, .1], [.048, .005, .004], 0x603d34)
	for (const s of [-1, 1]) {
		shop.add(oval(.021, .008, .007).rotateY(s * .37).translate(s * .034, .005, .095), 0xb09279, "enamel")
		shop.add(oval(.008, .008, .006).translate(s * .033, .005, .1), hair, "enamel")
		shop.box([s * .034, .024, .094], [.044, .006, .01], hair, "enamel", [0, -s * .33, s * .12])
		shop.add(oval(.028, .056, .046).translate(s * .092, .003, -.008), ink, "enamel")
		shop.add(oval(.012, .041, .032).translate(s * .115, .003, -.008), webbing, "enamel")
		shop.rod([s * .108, .018, 0], [s * .062, .119, -.014], .01, ink, "enamel")
	}
	shop.rod([.101, -.012, .01], [.056, -.054, .126], .005, ink, "enamel")
	shop.add(oval(.021, .011, .013).translate(.04, -.054, .125), ink, "enamel")
	if (helmet) {
		shop.add(profile([.032, .118, .141], [.071, .117, .131], [.134, .091, .1], [.157, .049, .064]), webbing, "enamel")
		shop.add(profile([.033, .121, .142], [.052, .122, .142]), ink, "enamel")
		shop.box([0, .076, .134], [.062, .062, .03], slate)
		shop.box([0, .079, .151], [.039, .018, .006], tape)
		for (const s of [-1, 1]) shop.add(oval(.055, .034, .024).rotateY(s * .38).translate(s * .042, .007, .097), 0x212930, "enamel")
	} else {
		shop.add(new THREE.TorusGeometry(.109, .009, 6, 16, Math.PI).scale(1, 1.28, 1), ink, "enamel")
	}
	const head = part(torso, 0, .696, .035)
	const limbs = [-1, 1].map(side => {
		shop.add(profile([-.327, .055, .064], [-.25, .067, .074], [-.102, .08, .083],
			[.005, .078, .08], [.052, .05, .055], [.062, .018, .02]), coat, "enamel")
		shop.add(profile([-.193, .079, .084], [-.122, .082, .087]), brass, "enamel")
		shop.add(profile([-.173, .081, .085], [-.153, .082, .086]), tape, "enamel")
		const arm = part(torso, side * shoulder, .54, 0)
		shop.add(profile([-.287, .043, .042], [-.235, .046, .045], [-.157, .052, .049], [-.072, .063, .066], [.023, .055, .06]), coat, "enamel")
		shop.add(profile([-.297, .048, .049], [-.259, .049, .052]), ink, "enamel")
		shop.add(oval(.043, .069, .033).translate(0, -.34, 0), seated ? skin : ink, "enamel")
		for (let i = 0; i < 4; i++) shop.add(oval(.011, .04, .017).translate((i-1.5) * .018, -.386, .008), seated ? skin : ink, "enamel")
		shop.add(oval(.019, .04, .018).translate(-side * .034, -.339, .021), seated ? skin : ink, "enamel")
		if (side < 0 && !seated) {
			// Handheld meter, analogue window and probe.
			shop.box([0, -.348, .056], [.104, .154, .067], 0xb47624)
			shop.box([0, -.353, .092], [.087, .115, .009], ink)
			shop.box([0, -.379, .098], [.072, .041, .006], 0x9fbd9a)
			for (let i = -1; i <= 1; i++) shop.box([.024 * i, -.318, .098], [.015, .016, .008], i ? brass : 0xc4491c)
			shop.rod([.036, -.413, .049], [.036, -.536, .049], .006, ink, "enamel")
		}
		const elbow = part(arm, 0, -.294, 0)
		shop.add(profile([-.464, .064, .065], [-.407, .075, .074], [-.192, .085, .093], [.002, .091, .097]), slate, "enamel")
		shop.box([side * .078, -.201, 0], [.044, .158, .136], webbing)
		const thigh = part(body, side * .097, hip, 0)
		shop.add(profile([-.391, .064, .065], [-.226, .074, .077], [-.098, .069, .075], [.031, .067, .068]), slate, "enamel")
		if (!seated) shop.add(oval(.071, .094, .044).translate(0, -.035, .056), ink, "enamel")
		const shin = part(thigh, 0, -.43, 0)
		shop.add(profile([-.079, .069, .082], [.082, .067, .077], [.131, .074, .078]), ink, "enamel")
		shop.add(new RoundedBoxGeometry(.139, .104, .261, 2, .042).translate(0, -.052, .051), ink, "enamel")
		shop.box([0, -.097, .047], [.141, .022, .265], 0x121213)
		const boot = part(shin, 0, -.43, 0)
		if (seated) {
			thigh.rotation.x = -1.52
			boot.rotation.x = Math.acos((hip - .108 - .43 * Math.cos(1.52)) / .43)
			shin.rotation.x = -thigh.rotation.x - boot.rotation.x
		}
		return { side, arm, elbow, thigh, shin, boot }
	})
	const shade = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2).scale(.48, 1, .36)
	const color = new Float32Array(shade.attributes.position.count * 4)
	color[3] = .82
	shade.setAttribute("color", new THREE.BufferAttribute(color, 4))
	const shadow = new THREE.Mesh(shade, new THREE.MeshBasicMaterial({ vertexColors:true, transparent: true, depthWrite:false }))
	shadow.position.y = .005
	body.add(shadow)
	return { post, body, torso, head, limbs, duty, hip }
}

// Plant one boot for half a stride. The knee closes as the other foot clears the road.
function step(leg: ReturnType<typeof fieldAgent>["limbs"][number], height: number, stride: number, pace: number) {
	const t = (stride + (leg.side > 0 ? 1 : 0)) % 2
	const travel = (t < 1 ? .5 - t : THREE.MathUtils.smoothstep(t, 1, 2) - .5) * .44 * pace
	const rest = 1 - pace
	const spread = leg.side * .076 * rest
	const offset = travel + leg.side * .068 * rest
	const drop = (height - .108 - (t > 1 ? .107 * Math.sin((t - 1) * Math.PI) * pace : 0)) / Math.cos(spread)
	const bend = Math.acos(Math.min(1, Math.hypot(drop, offset) / .86))
	const pitch = -Math.atan2(offset, drop)
	leg.thigh.position.y = height
	leg.thigh.rotation.set(pitch - bend, 0, spread, "ZXY")
	leg.shin.rotation.x = 2 * bend
	leg.boot.rotation.set(-pitch - bend, leg.side * .15 * rest, -spread, "XZY")
}

type Action = Exclude<CrewTask, "auto"> | "walking"
type Person = ReturnType<typeof fieldAgent> & {
	action: Action, until: number, clock: number, stride: number, pace: number, direction: number, glance: number
}

// The centre lane is clear between the two cone rows. Pause and scan at each end.
function patrol(p: Person, dt: number) {
	const body = p.body
	const turn = p.direction === 1 ? 0 : Math.PI
	body.rotation.y += THREE.MathUtils.clamp(turn - body.rotation.y, -dt * 3, dt * 3)
	if (Math.abs(turn - body.rotation.y) > .01) return 0
	const remaining = p.direction === 1 ? 7.48 - body.position.z : body.position.z
	const travel = Math.min(remaining, dt * .99)
	body.position.z += p.direction * travel
	p.stride += travel / .44
	if (remaining <= travel) {
		p.direction *= -1
		p.action = "observe"
		p.until = 1.7 + Math.random() * 2
	}
	return travel / dt
}

export class FieldCrew {
	private readonly people: Person[] = []
	private readonly orders: Record<CrewGroup, CrewTask> = { watch: "auto", chart: "auto", service: "auto", console: "auto" }

	constructor(scene: THREE.Scene, paint: Finishes, dispatch: THREE.Group, radio: THREE.Group) {
		const place = (parent: THREE.Object3D, duty: CrewGroup, x: number, z: number, yaw: number,
			fitted: boolean, skin: number, coat: number, action: Action) => {
			const agent = fieldAgent(paint, duty, fitted, skin, coat)
			agent.post.name = "crew-" + duty + "-" + (1 + this.people.filter(p => p.duty === duty).length)
			agent.post.position.set(x, 0, z)
			agent.post.rotation.y = yaw
			parent.add(agent.post)
			this.people.push({ ...agent, action, clock: Math.random() * 12, until: 2 + Math.random() * 4,
				stride: 0, pace: 0, direction: 1, glance: 0 })
		}
		// Anchor the chairs to their desks, including any subsequent sandbox transform.
		place(dispatch, "console", -.34, .906, Math.PI, true, 0xbb8667, 0xbcae8d, "operate")
		place(radio, "console", -.34, .906, Math.PI, false, 0x946047, 0x909f9b, "operate")
		place(scene, "watch", -3.61, 5.34, 1.56, false, 0xb57d59, 0x999779, "report")
		place(scene, "service", .74, 3.12, Math.PI, true, 0xbb8366, 0x869392, "walking")
		place(scene, "chart", 2.79, 1.63, -.97, true, 0x8f5940, 0xd49a40, "operate")
		place(scene, "chart", -2.46, -19.1, 2.55, false, 0xbc8666, 0xc18a39, "operate")
		this.update(0, "idle", false, true)
	}

	read(): CrewReading[] {
		return CREW_GROUPS.map(group => {
			const team = this.people.filter(p => p.duty === group)
			const count = (action: Action) => team.filter(p => p.action === action).length
			return { group, task: this.orders[group], count: team.length, working: count("operate"),
				reporting: count("report"), observing: count("observe"), walking: count("walking") }
		})
	}

	assign(group: CrewGroup | "all", task: CrewTask, phase: LoopPhase, alert: boolean, reduced: boolean) {
		for (const duty of CREW_GROUPS) if (group === "all" || duty === group) this.orders[duty] = task
		for (const p of this.people) if (group === "all" || p.duty === group) p.until = 0
		this.update(0, phase, alert, reduced)
	}

	update(dt: number, phase: LoopPhase, alert: boolean, snap = dt === 0) {
		const blend = snap ? 1 : 1 - Math.exp(-dt * 7)
		for (const p of this.people) {
			const { duty, torso, head, limbs, hip } = p
			const order = this.orders[duty], seated = duty === "console"
			let requested: CrewTask = alert ? "report" : order
			if (requested === "auto") {
				if (seated && phase !== "idle") requested = "operate"
				if (duty === "watch" && phase === "tool") requested = "report"
				if (duty === "chart" && phase === "reason") requested = "operate"
			}
			if (requested !== "auto") {
				p.action = requested
				p.until = .7
			} else if ((p.until -= dt) <= 0) {
				p.until = 2.2 + Math.random() * 3.2
				p.glance = Math.random() * 1.5 - .75
				const roll = Math.random()
				if (duty === "service") p.action = "walking"
				else if (roll < .17) p.action = "report"
				else p.action = roll < (duty === "watch" ? .85 : .40) ? "observe" : "operate"
			}

			const speed = p.action === "walking" && dt > 0 ? patrol(p, dt) : 0
			p.pace += (speed - p.pace) * blend
			p.clock += dt
			const t = p.clock, walking = p.action === "walking"
			const speaking = p.action === "report", working = p.action === "operate"
			const watching = p.action === "observe"

			const wave = Math.cos(p.stride * Math.PI) * p.pace
			const look = watching ? p.glance + .46 * Math.sin(t * 1.12) : .09 * Math.sin(t * 1.51)
			const pitch = seated ? .084 : working ? .45 : watching ? -.23 : .07
			head.rotation.y += (look - head.rotation.y) * blend
			head.rotation.x += (pitch + .057 * Math.sin(t * (speaking ? 5 : 1.62)) - head.rotation.x) * blend
			torso.rotation.y += ((watching ? look * (seated ? .042 : .31) : wave * .095) - torso.rotation.y) * blend
			torso.rotation.x += ((seated ? .085 : .022) + .005 * Math.sin(t * 2.1) - torso.rotation.x) * blend
			torso.position.y = hip - Math.abs(wave) * .027

			for (const leg of limbs) {
				const { side, arm, elbow } = leg
				let lift = -.026 - side * wave * .43, bend = -.39, inward = -side * .13
				if (speaking && side > 0) {
					// Touch the earcup without disturbing the meter in the other hand.
					lift = -1.19
					bend = -2.42
					inward = -.25
				} else if (seated) {
					lift = -.96
					bend = -.751 + (working ? .018 * Math.sin(t * (side > 0 ? 15 : 18)) : 0)
					inward = -side * .31
				} else if (!walking && side < 0) {
					lift = working ? -.64 + .06 * Math.sin(t * 2.4) : -.35
					bend = working ? -1.53 : -1.14
					inward = working ? .35 : .59
				}
				arm.rotation.x += (lift - arm.rotation.x) * blend
				arm.rotation.z += (side * (seated ? 0 : .13) - arm.rotation.z) * blend
				elbow.rotation.x += (bend - elbow.rotation.x) * blend
				elbow.rotation.z += (inward - elbow.rotation.z) * blend
				if (!seated) step(leg, torso.position.y, p.stride, p.pace)
			}
		}
	}
}
