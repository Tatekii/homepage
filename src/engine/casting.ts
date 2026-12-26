import * as THREE from "three"
import type { Vec3 } from "./CommandStage"

// Batch the stationary, multicolour armour of each articulated assembly. The
// joints are local to that assembly, so it can still be moved with a scene edit.
export class Casting {
	private xyz: number[] = []
	private rgb: number[] = []
	private normals: number[] = []
	private triangles: number[] = []
	private outline: number[] = []
	add(g: THREE.BufferGeometry, color: number, ink = false) {
		const c = new THREE.Color(color)
		const { position, normal } = g.attributes
		const base = this.xyz.length / 3
		for (let i = 0; i < position.count; i++) {
			this.xyz.push(position.getX(i), position.getY(i), position.getZ(i))
			this.rgb.push(c.r, c.g, c.b)
			this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
		}
		for (let i = 0; i < (g.index?.count ?? position.count); i++) this.triangles.push(base + (g.index?.getX(i) ?? i))
		if (ink) {
			const edges = new THREE.EdgesGeometry(g, 34)
			for (const n of edges.attributes.position.array) this.outline.push(n)
			edges.dispose()
		}
		g.dispose()
	}
	box(pos: Vec3, size: Vec3, color: number, rot: Vec3 = [0, 0, 0], ink = true) {
		const g = new THREE.BoxGeometry(...size)
		g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...pos)
		this.add(g, color, ink)
	}
	rod(a: Vec3, b: Vec3, r: number, color: number, top = r, n = 10) {
		const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
		const g = new THREE.CylinderGeometry(top, r, d.length(), n)
		const center = new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), 0.5)
		g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
		g.translate(center.x, center.y, center.z)
		this.add(g, color)
	}
	cable(points: Vec3[], radius: number, paint: number) {
		const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
		this.add(new THREE.TubeGeometry(path, 32, radius, 7, false), paint)
	}
	finish(name: string, ramp?: THREE.Texture) {
		const g = new THREE.BufferGeometry()
		g.setAttribute("position", new THREE.Float32BufferAttribute(this.xyz, 3))
		g.setAttribute("color", new THREE.Float32BufferAttribute(this.rgb, 3))
		g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3))
		g.setIndex(this.triangles)
		g.computeBoundingBox()
		const center = g.boundingBox!.getCenter(new THREE.Vector3())
		g.translate(-center.x, -center.y, -center.z)
		const paint = ramp ? new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp })
			: new THREE.MeshBasicMaterial({ vertexColors: true })
		const surface = new THREE.Mesh(g, paint)
		surface.castShadow = surface.receiveShadow = !!ramp
		surface.name = name
		surface.position.copy(center)
		if (this.outline.length) {
			const edge = new THREE.BufferGeometry()
			edge.setAttribute("position", new THREE.Float32BufferAttribute(this.outline, 3))
			edge.translate(-center.x, -center.y, -center.z)
			surface.add(new THREE.LineSegments(edge, new THREE.LineBasicMaterial({ color: 0x0c1120 })))
		}
		return surface
	}
}
