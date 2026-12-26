import * as THREE from "three"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

/** Parts are dimensioned in millimetres. Both movable pivots use scene metres. */
export function buildTelephone() {
	const phone = new THREE.Group(), receiver = new THREE.Group()
	phone.name = "hotline"
	phone.position.set(0, 0.96, 8.05)
	phone.rotation.y = -0.105
	phone.scale.setScalar(1.29)
	receiver.name = "receiver"
	receiver.position.set(0, 0.174, -0.057)
	phone.add(receiver)

	const red = new THREE.MeshStandardMaterial({ color: 0xd81416, roughness: 0.23 })
	const trim = new THREE.MeshStandardMaterial({ color: 0xc1af91, roughness: 0.31, metalness: 0.66 })
	const dark = new THREE.MeshStandardMaterial({ color: 0x270d0c, roughness: 0.5 })
	const lamp = new THREE.MeshBasicMaterial({ color: 0x620904 })
	const parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
	function add(g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
		if (!parts.has(mat)) parts.set(mat, [])
		parts.get(mat)!.push((g.index ? g.toNonIndexed() : g).translate(x, y, z))
	}
	function assemble(parent: THREE.Group) {
		for (const [mat, pieces] of parts) {
			const mesh = new THREE.Mesh(mergeGeometries(pieces).scale(0.001, 0.001, 0.001), mat)
			mesh.castShadow = mesh.receiveShadow = mat !== lamp
			parent.add(mesh)
			for (const g of pieces) g.dispose()
		}
		parts.clear()
	}
	const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, r)
	const turn = Math.PI * 2
	const spun = (profile: number[][]) => new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 40)

	// Tapered casting with a sloping dial face, rubber feet and recessed bell grille.
	const body = box(202, 102, 220, 19)
	const p = body.attributes.position
	for (let i = 0; i < p.count; i++) {
		const t = (p.getY(i) + 51) / 102, z = p.getZ(i) * (1 - 0.08 * t)
		p.setXYZ(i, p.getX(i) * (1 - t * 0.21), 10 + t * (85 - 0.43 * z), z)
	}
	body.computeVertexNormals()
	add(body, red)
	add(box(195, 8, 211, 4), dark, 0, 10, 0)
	for (const s of [-1, 1]) {
		for (const f of [-1, 1]) {
			add(new THREE.CylinderGeometry(13, 13, 7, 16), dark, s * 72, 3.5, f * 87)
			add(box(22, 48, 16, 7), red, s * 59, f > 0 ? 143 : 149, -57 + f * 30)
		}
		add(box(25, 41, 53, 8), red, s * 59, 129, -57)
		add(new THREE.CylinderGeometry(7, 8, 8, 20), trim, s * 59, 151, -57)
	}
	for (let i = -3; i <= 3; i++) add(box(2.6, 10, 2.8, 1), dark, i * 6, 22, 108)

	// A raised brass rotor with ten through holes above a fixed paper number ring.
	const slope = Math.atan(0.43) - Math.PI / 2
	const dial = (g: THREE.BufferGeometry, mat: THREE.Material, h: number, x = 0, y = 0) =>
		add(g.translate(x, y, h).rotateX(slope), mat, 0, 81.67, 31)
	const disc = (r: number, height: number) => new THREE.CylinderGeometry(r, r, height, 64).rotateX(Math.PI / 2)
	dial(disc(63, 7), dark, 2)
	dial(new THREE.TorusGeometry(61, 1.9, 8, 64), trim, 5.4)
	const rotor = new THREE.Shape().absarc(0, 0, 48, 0, turn, false)
	const label = new THREE.MeshStandardMaterial({ color: 0xf7e6c7, roughness: 0.72 })
	if (typeof document !== "undefined") {
		const paper = document.createElement("canvas")
		paper.width = paper.height = 512
		const ctx = paper.getContext("2d")!
		ctx.fillStyle = "#fff7e6"
		ctx.fillRect(0, 0, 512, 512)
		ctx.textAlign = "center"
		ctx.textBaseline = "middle"
		ctx.fillStyle = "#201919"
		ctx.font = "bold 34px Arial"
		for (let i = 0; i < 10; i++) {
			const a = (i + 0.5) * turn / 12
			ctx.fillText(String((i + 1) % 10), 256 + 231 * Math.cos(a), 256 - 231 * Math.sin(a))
		}
		ctx.font = "bold 32px monospace"
		ctx.fillText("014", 256, 256)
		ctx.fillRect(192, 230, 128, 3)
		ctx.fillRect(192, 278, 128, 3)
		label.map = new THREE.CanvasTexture(paper)
		label.map.colorSpace = THREE.SRGBColorSpace
		label.addEventListener("dispose", () => label.map?.dispose())
	}
	dial(new THREE.CircleGeometry(59, 64), label, 5.6)
	for (let i = 0; i < 10; i++) {
		const a = (i + 0.5) * turn / 12
		rotor.holes.push(new THREE.Path().absarc(36 * Math.cos(a), 36 * Math.sin(a), 8, 0, turn, true))
	}
	rotor.holes.push(new THREE.Path().absarc(0, 0, 21, 0, turn, true))
	dial(new THREE.ExtrudeGeometry(rotor, { depth: 3, bevelSegments: 2, bevelThickness: 0.65, bevelSize: 0.55, curveSegments: 14 }), trim, 7)
	dial(new THREE.TorusGeometry(21, 1.7, 8, 48), dark, 10.2)
	dial(box(29, 6, 9, 2).rotateZ(-0.41), trim, 12, 43, -20)
	dial(disc(7, 4), trim, 1, 68, -40)
	dial(new THREE.SphereGeometry(5.1, 20, 12), lamp, 3, 68, -40)

	// Strain relief, coiled handset lead, and the return to the left socket.
	const wire = [new THREE.Vector3(-139, 146, -57), new THREE.Vector3(-159, 136, -55), new THREE.Vector3(-165, 72, -54)]
	for (let i = 0; i <= 160; i++) {
		const a = i * turn / 10
		wire.push(new THREE.Vector3(-157 + Math.cos(a) * 7, 10 + Math.sin(a) * 7, -52 + 0.77 * i))
	}
	wire.push(new THREE.Vector3(-141, 9, 86), new THREE.Vector3(-120, 12, 77), new THREE.Vector3(-95, 26, 58))
	add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 312, 2.7, 7), dark)
	assemble(phone)

	// Bowed rectangular grip and flared screw-on cups. Keep the whole handset movable.
	const grip = new THREE.BoxGeometry(254, 34, 45, 30, 8, 10)
	const pos = grip.attributes.position, core = new THREE.Vector3(), v = new THREE.Vector3()
	for (let i = 0; i < pos.count; i++) {
		v.fromBufferAttribute(pos, i)
		core.set(THREE.MathUtils.clamp(v.x, -115, 115), THREE.MathUtils.clamp(v.y, -5, 5), THREE.MathUtils.clamp(v.z, -10.5, 10.5))
		v.sub(core).setLength(12).add(core)
		const bend = (v.x / 127) ** 2
		pos.setXYZ(i, v.x, v.y - 14 * bend, v.z * (1 + 0.34 * bend))
	}
	grip.computeVertexNormals()
	add(grip, red)
	for (const s of [-1, 1]) {
		const cup = (g: THREE.BufferGeometry, mat: THREE.Material) => add(g.rotateZ(-s * 0.24), mat, s * 119, -7, 0)
		cup(spun([[0, -53], [33, -53], [36, -51], [36, -43], [34, -41], [31, -32], [28, -4], [26, 3], [20, 8], [12, 11], [0, 12]]), red)
		cup(spun([[34, -42], [35.3, -41], [34, -40]]), dark)
		cup(spun([[31, -52], [32, -56], [34, -57], [36, -56], [36, -51]]), red)
		for (let i = 0; i < 12; i++) {
			const a = i * turn / 12
			cup(new THREE.CircleGeometry(2, 8).rotateX(Math.PI / 2).translate(14 * Math.cos(a), -53.2, 14 * Math.sin(a)), dark)
		}
	}
	assemble(receiver)
	return { phone, receiver, lamp }
}
