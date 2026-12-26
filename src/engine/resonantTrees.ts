import * as THREE from "three"
import { Workshop, type Finishes } from "./bureauMaterials"

// A forked branch and its leaves are drawn together on each twig. Varying
// the planes around each bough keeps the crown open in the high street view.
function foliage() {
	const c = document.createElement("canvas")
	c.width = c.height = 256
	const ctx = c.getContext("2d")!
	const random = THREE.MathUtils.seededRandom
	for (let j = -2; j <= 2; j++) {
		const x = 124 + j * 47, y = 10 + j * j * 23
		ctx.beginPath()
		ctx.moveTo(128, 252)
		ctx.quadraticCurveTo(129, 132, x, y)
		ctx.strokeStyle = "#473123"
		ctx.lineWidth = 3
		ctx.stroke()
		for (let i = 0; i < 92; i++) {
			const k = random()
			const u = 128 + (x - 128) * k * k + (random() - .5) * 72
			const v = 204 + (y - 204) * k + random() * 34
			ctx.fillStyle = ["#a95e20","#dc8b18","#d9a638","#774428","#f0c750"][i % 5]
			ctx.beginPath()
			ctx.ellipse(u, v, random() * 5 + 3, random() * 9 + 4, random() * Math.PI, 0, 2 * Math.PI)
			ctx.fill()
		}
	}
	const map = new THREE.CanvasTexture(c)
	map.colorSpace = THREE.SRGBColorSpace
	const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.39, emissive: 0x382006, emissiveMap: map })
	m.addEventListener("dispose", () => map.dispose())
	return m
}

export function buildTrees(paint: Finishes) {
	const wood = new Workshop(paint), random = THREE.MathUtils.seededRandom
	random(902)
	const trees = [[-1,-6],[1,-8],[-1,-32],[1,-39],[-1,-49],[1,-54],[-1,14],[1,26],[-1,38]]
	const crowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), foliage(), trees.length * 48)
	const leaf = new THREE.Object3D(), color = new THREE.Color()
	let count = 0
	for (const [s, z] of trees) {
		const x = 9.82 * s
		const height = 2.45 + random() * 1.1
		wood.box([x, .15, z], [1.54, .022, 1.56], 0x332e24, "steel")
		for (let j = -6; j <= 6; j++) wood.box([x + j * .11, .17, z], [.05, .025, 1.48], 0x5b5244, "steel")
		wood.add(new THREE.CylinderGeometry(.126, .221, height, 9).translate(x, height / 2 + .12, z), 0x493b2b, "wood")
		for (let i = 0; i < 8; i++) {
			const a = i * 2.4 + s, dx = Math.cos(a), dz = Math.sin(a)
			const y = height + 1.6 + i * .34
			const endX = x + dx * 1.49 - s * .53, endZ = z + dz * 1.77
			wood.rod([x,height-.28,z], [x+dx*.68,height+.79,z+dz*.85], .074, 0x493b2b,"wood")
			wood.rod([x+dx*.68,height+.79,z+dz*.85], [endX,y,endZ], .045, 0x594032,"wood")
			for (let j = 0; j < 6; j++) {
				leaf.position.set(endX+random()-.5, y+random()*.78, endZ+random()-.5)
				leaf.rotation.set(random()*1.41-.6, j*2.4+a, random()*1.6-.8)
				leaf.scale.setScalar(1.46 + random()*.78)
				leaf.updateMatrix()
				crowns.setMatrixAt(count,leaf.matrix)
				crowns.setColorAt(count++,color.setScalar(.4+random()*.6))
			}
		}
	}
	const root = wood.finish("street-trees")
	root.add(crowns)
	return root
}
