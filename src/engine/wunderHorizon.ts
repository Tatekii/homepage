import * as THREE from "three"

// Cylindrical painting for the bridge's spherical display. The polar caps
// continue the end colours so even a straight-up view has no stretched seam.
const width = 4096, height = 1536, mid = height / 2, horizon = mid + 34
// Project the optical display and the painted horizon onto the same sphere.
export const horizonRadius = 70
export const horizonLevel = -0.18
const sunX = width * 0.55, sunY = mid - width / 40

function paintHorizon() {
	const sheet = document.createElement("canvas")
	sheet.width = width
	sheet.height = height
	const ctx = sheet.getContext("2d", { alpha: false })!
	let seed = 38081
	const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
	const paint = (from: number, to: number, colors: string[]) => {
		const g = ctx.createLinearGradient(0, from, 0, to)
		colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c))
		ctx.fillStyle = g
		ctx.fillRect(0, from, width, to - from)
	}
	const glow = (x: number, y: number, w: number, h: number, color: string) => {
		ctx.save()
		ctx.translate(x, y)
		ctx.scale(w, h)
		const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
		g.addColorStop(0, color)
		g.addColorStop(1, color.slice(0, 7) + "00")
		ctx.fillStyle = g
		ctx.fillRect(-1, -1, 2, 2)
		ctx.restore()
	}
	function brush(x: number, y: number, w: number, h: number, rise = 0) {
		ctx.beginPath()
		ctx.moveTo(x - w, y - rise)
		ctx.quadraticCurveTo(x, y - h, x + w, y + rise)
		ctx.quadraticCurveTo(x, y + h, x - w, y - rise)
		ctx.fill()
	}
	paint(0, horizon, ["#0a214b", "#0c377a", "#1064ab", "#34b2df", "#ffefe0"])
	// Fine high-altitude ice streaks.
	ctx.fillStyle = "#c8ffff29"
	for (let i = 0; i < 42; i++) {
		const x = 290 + random() * (width - 580), y = 152 + random() * 450, tilt = random() * 0.20 - 0.12
		for (let j = 0; j < 11; j++) {
			const w = 20 + random() * 164, delta = random() * 144 - 72
			brush(x + delta, y + delta * tilt + random() * 29, w, 1 + random() * 9, w * tilt)
		}
	}

	// Build cumulus banks out of overlapping, progressively smaller billows.
	// Clipping several inks against the same contour keeps the sunlit rim
	// continuous across the lobes of each thunderhead.
	function cloud(ctx: CanvasRenderingContext2D, x: number, base: number, r: number, distant = false) {
		const flank = Math.sin((sunX - x) * 2 * Math.PI / width) > 0 ? 1 : -1
		ctx.save()
		ctx.translate(x, base)
		ctx.scale(flank * r, r)
		const mass = new Path2D()
		const puff = (px: number, py: number, w: number, h: number) => {
			mass.moveTo(px + w, py)
			mass.ellipse(px, py, w, h, 0, 0, Math.PI * 2)
			for (let j = 0; j < 17; j++) {
				const a = j / 17 * Math.PI * 2, s = (0.06 + random() * 0.23) * h
				const l = px + Math.cos(a) * w * 0.93, t = py + Math.sin(a) * h * 0.91
				mass.moveTo(l + s, t)
				mass.arc(l, t, s, 0, Math.PI * 2)
			}
		}
		puff(0, -0.07, 1.3, 0.13)
		for (let i = 0; i < 19; i++) {
			const l = random() * 2.32 - 1.16
			const s = (0.19 + random() * 0.29) * (1 - Math.abs(l) * 0.65)
			puff(l, -s * 0.82, s * 1.35, s)
		}
		const lift = 0.56 + random() * 0.61
		for (let i = 0; i < 8; i++) {
			const s = random() * 0.28 + 0.19
			puff(random() * 0.60 - 0.3, -i * 0.13 * lift - 0.35, s * 1.17, s)
		}
		ctx.fillStyle = "#fff8db"
		ctx.fill(mass)
		ctx.clip(mass)
		const fill = (dx: number, dy: number, color: string) => {
			ctx.save()
			ctx.translate(dx, dy)
			ctx.fillStyle = color
			ctx.fill(mass)
			ctx.restore()
		}
		fill(-0.045, 0.048, "#f8edd9")
		fill(-0.12, 0.13, distant ? "#d8dce7" : "#ced5e4")
		fill(-0.31, 0.19, distant ? "#bbc9df" : "#a6b7d8")
		fill(-0.48, 0.39, distant ? "#98b7d4" : "#657fb0")
		// Broken secondary ridges and individual curling edges catch the light.
		if (!distant) {
			for (let i = 0; i < 22; i++) {
				const l = random() * 1.84 - 0.92
				const t = -random() * (1.32 - Math.abs(l)), a = 0.04 + random() * 0.21
				const cell = new Path2D()
				for (let j = 0; j < 10; j++) {
					const radius = (0.12 + random() * 0.67) * a
					const px = l + (random() - 0.5) * a * 1.86, py = t + (random() - 0.5) * a
					cell.moveTo(px + radius, py)
					cell.arc(px, py, radius, 0, Math.PI * 2)
				}
				ctx.save()
				ctx.fillStyle = l > 0 ? "#fff8dc85" : "#eafafe55"
				ctx.fill(cell)
				ctx.clip(cell)
				ctx.translate(-a * 0.12, a * 0.17)
				ctx.fillStyle = l > 0 ? "#a0b4db88" : "#536ca9b3"
				ctx.fill(cell)
				ctx.restore()
			}
		}
		const shade = ctx.createLinearGradient(0, -1, 0, 0.19)
		shade.addColorStop(0, "#45518500")
		shade.addColorStop(1, distant ? "#6197c063" : "#42538495")
		ctx.fillStyle = shade
		ctx.fillRect(-2, -1, 4, 1.3)
		ctx.restore()
	}
	for (let x = 108; x < width - 108; x += 62 + random() * 65) cloud(ctx, x, horizon - 5, 20 + random() * 52, true)
	// A clear sight line through the banks in front of the helm.
	for (const [x, size] of [[272, 116], [488, 212], [663, 80], [908, 121], [1187, 198], [1620, 121],
		[1736, 114], [1900, 86], [2048, 44], [2488, 72], [2696, 209], [2870, 123], [3272, 276], [3650, 89], [3801, 151]]) {
		cloud(ctx, x, horizon - 14, size)
		cloud(ctx, x + size * 0.33, horizon - 13, size * 0.55)
		for (let j = 0; j < 16; j++) {
			ctx.fillStyle = "#ffefcf2c"
			brush(x + size * (random() - 0.5), horizon - 62 - random() * size * 0.55, 10 + random() * size, random() * 7, random() * 4)
		}
	}
	paint(horizon - 114, horizon, ["#ffe8ce00", "#ffebc5cb"])
	glow(sunX, sunY + 61, 558, 310, "#fff3c6cc")
	glow(sunX, sunY, 145, 145, "#ffc270cd")
	glow(sunX, sunY, 82, 82, "#fffbb0ea")
	glow(sunX, sunY, 185, 6, "#ffefd3cb")
	ctx.fillStyle = "#fffef3"
	ctx.beginPath()
	ctx.arc(sunX, sunY, 24, 0, Math.PI * 2)
	ctx.fill()

	// The colour and sun path are fixed in the sky. Wave detail moves in world space.
	paint(horizon, height, ["#ff8864", "#ed2328", "#b01430", "#841027", "#660e25", "#500d25"])
	glow(sunX, horizon - 8, 352, 592, "#fff2aaa0")
	// Ridgelines are cylindrical with the same phase at both ends.
	for (let layer = 0; layer < 3; layer++) {
		const y = horizon + 3 + layer * 18
		const ridge = ctx.createLinearGradient(0, y - 34, 0, y)
		const profile: number[] = []
		ridge.addColorStop(0, ["#8e829f", "#5a5278", "#483459"][layer])
		ridge.addColorStop(1, ["#cfa697", "#a97684", "#793e5d"][layer])
		ctx.fillStyle = ridge
		ctx.beginPath()
		ctx.moveTo(0, y)
		for (let x = 0; x <= width; x += 2) {
			const a = x * 2 * Math.PI / width + layer * 0.72
			const h = Math.sin(a * 7) * 29 + Math.sin(a * 16) * 12 + Math.cos(a * 57) * 4 + Math.sin(a * 81) * 3 + random() * 2
			const elevation = Math.max(0, h - layer * 12) * Math.min(1, Math.abs(x - sunX) / 224)
			profile.push(elevation)
			ctx.lineTo(x, y - elevation)
		}
		ctx.lineTo(width, y)
		ctx.fill()
		ctx.save()
		ctx.clip()
		// Sun-facing folds are broken up by a second, shorter range at the coast.
		for (let i = 4; i < profile.length - 4; i += 3) {
			const x = 2 * i, rise = profile[i]
			if (rise < 2) continue
			const exposure = Math.sin((x - sunX) * Math.PI * 2 / width)
			const slope = exposure * (profile[i + 3] - profile[i - 3])
			ctx.fillStyle = slope > 1 ? "#ffd8a533" : "#47284916"
			ctx.beginPath()
			ctx.moveTo(x - 7, y - profile[i - 3])
			ctx.lineTo(x, y - rise)
			ctx.lineTo(x + 5, y - profile[i + 3])
			ctx.lineTo(x + exposure * rise * 0.3, y - rise * 0.42)
			ctx.lineTo(x - exposure * rise * 0.76, y)
			ctx.fill()
		}
		ctx.restore()
		for (let i = 0; i < profile.length; i += 2) {
			if (profile[i] < 2) continue
			ctx.fillStyle = "#69264744"
			brush(i * 2, y + 1 + random() * 5, 3 + random() * 12, random() * 3)
			ctx.fillStyle = "#ffddac5f"
			brush(i * 2, y + 1, random() * 11, 1)
		}
	}
	// Draw the nearby banks separately so each can pass the ship at its own depth.
	const banks = document.createElement("canvas")
	banks.width = 1536
	banks.height = 1024
	const ink = banks.getContext("2d")!
	for (let i = 0; i < 6; i++) {
		const x = i % 3 * 512 + 256, y = Math.floor(i / 3) * 512 + 428
		cloud(ink, x + 23 * Math.cos(i), y, 123 + i * 5)
		cloud(ink, x - 108, y - 4, 42 + 39 * random())
		cloud(ink, x + 104, y - 3, 44 + 38 * random())
		// Frayed edges and thin trails break up the bases of the towers.
		for (let j = 0; j < 29; j++) {
			ink.fillStyle = j % 3 ? "#c0d6f55f" : "#fff1d477"
			ink.beginPath()
			ink.ellipse(x + (random() - .5) * 340, y + (random() - .76) * 84,
				12 + random() * 63, 1 + random() * 3, 0, 0, Math.PI * 2)
			ink.fill()
		}
	}
	const clouds = new THREE.CanvasTexture(banks)
	clouds.colorSpace = THREE.SRGBColorSpace
	const map = new THREE.CanvasTexture(sheet)
	map.colorSpace = THREE.SRGBColorSpace
	map.wrapS = THREE.RepeatWrapping
	return { map, clouds }
}

// The ship faces -Z. Each bank moves aft in 3D, projected onto the outside of
// the glass. The far ends of the flight path fade into haze before recycling.
function buildClouds(atlas: THREE.Texture, travel: THREE.IUniform<number>) {
	const banks: number[] = []
	// A clear central lane between high towers, low banks and passing wisps.
	const layers = [
		[6.6, -1.24, 6.4, 6], [3, -1.23, 3.1, 10],
		[1.28, -0.62, 1.58, 12], [0.32, -0.066, 0.62, 41],
	]
	for (const [offset, altitude, size, count] of layers) {
		for (const side of [-1, 1]) {
			for (let i = 0; i < count; i++) {
				const phase = i * 2.4 + side * 1.12 + (side > 0 ? size : 0)
				const x = side * offset * (1 + 0.22 * Math.sin(phase))
				const y = altitude * (1 + (offset < 1 ? 1.1 : 0.31) * Math.cos(phase))
				const z = (i + 0.5 + side * 0.21) * 48 / count
				banks.push(x, y, z, size * (1 + 0.23 * Math.sin(phase * 1.84)))
			}
		}
	}
	const plane = new THREE.PlaneGeometry(1, 1, 8, 6)
	const geometry = new THREE.InstancedBufferGeometry()
	geometry.index = plane.index
	geometry.attributes = plane.attributes
	geometry.setAttribute("bank", new THREE.InstancedBufferAttribute(new Float32Array(banks), 4))
	geometry.instanceCount = banks.length / 4
	const material = new THREE.ShaderMaterial({
		uniforms: { atlas: { value: atlas }, travel },
		transparent: true, depthWrite: false, toneMapped: false,
		vertexShader: `
			attribute vec4 bank;
			uniform float travel;
			varying vec2 cloudUV;
			varying float opacity;
			void main() {
				vec3 c = vec3(bank.xy, mod(bank.z + travel, 48.) - 24.);
				vec3 right = normalize(vec3(-c.z, 0., c.x));
				vec3 up = cross(right, normalize(c));
				float range = length(c);
				float height = .28 + .19 * cos(float(gl_InstanceID) * 2.29) + .48 * smoothstep(3., 6., bank.w) + .32 * abs(c.y) / range;
				vec3 point = c + bank.w * (position.x * right + (uv.y - .164) * height * up);
				float id = mod(float(gl_InstanceID), 6.);
				vec2 cell = vec2(mod(id, 3.), floor(id / 3.));
				vec2 local = vec2(c.x > 0. ? 1.-uv.x : uv.x, uv.y);
				cloudUV = (cell + .003 + local * .994) / vec2(3., 2.);
				opacity = 1. - smoothstep(4., 20., range);
				// At flight altitude the passing vapour is pulled out along the course.
				if (abs(c.x) < .5) {
					point = c + bank.w * vec3(0., position.y * .175, position.x * sign(c.x) * 1.75);
					opacity = .42 * (1. - smoothstep(.74, 3.8, range));
				}
				gl_Position = projectionMatrix * modelViewMatrix * vec4(normalize(point) * ${horizonRadius.toFixed(1)}, 1.);
			}`,
		fragmentShader: `
			uniform sampler2D atlas;
			varying vec2 cloudUV;
			varying float opacity;
			void main() {
				vec4 cloud = texture2D(atlas, cloudUV);
				cloud.a *= smoothstep(.0, .17, opacity);
				gl_FragColor = vec4(mix(vec3(.92,.64,.48), cloud.rgb, .4 + .6 * opacity), cloud.a * opacity);
				#include <colorspace_fragment>
			}`,
	})
	material.addEventListener("dispose", () => atlas.dispose())
	const clouds = new THREE.Mesh(geometry, material)
	clouds.name = "clouds"
	clouds.frustumCulled = false
	clouds.renderOrder = -20
	return clouds
}

export function buildWunderHorizon() {
	const { map, clouds } = paintHorizon()
	const travel = { value: 0 }
	// Subtle wash at several scales breaks up the contours without another
	// full panorama. Sample the water in the horizontal plane at the nadir.
	const grain = new Uint8Array(128 * 128 * 2)
	for (let i = 0; i < grain.length; i++) grain[i] = (Math.sin(i * 4991.31) * 49152) & 255
	const noise = new THREE.DataTexture(grain, 128, 128, THREE.RGFormat)
	noise.wrapS = noise.wrapT = THREE.RepeatWrapping
	noise.generateMipmaps = true
	noise.minFilter = THREE.LinearMipmapLinearFilter
	noise.magFilter = THREE.LinearFilter
	noise.needsUpdate = true
	const material = new THREE.ShaderMaterial({
		side: THREE.BackSide, depthWrite: false, toneMapped: false,
		uniforms: { travel, painting: { value: map }, noiseMap: { value: noise } },
		vertexShader: `
			varying vec2 tex;
			varying vec3 viewRay;
			void main() {
				tex = uv;
				viewRay = normal;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
			}`,
		fragmentShader: `
			uniform sampler2D painting;
			uniform sampler2D noiseMap;
			uniform float travel;
			varying vec2 tex;
			varying vec3 viewRay;
			vec2 n(vec2 uv) { return texture2D(noiseMap,uv).rg - 0.5; }
			void main(){
				vec2 p = tex * vec2(8., 3.);
				vec2 jiggle = n(p)*2.3 + n(4.*p)*0.9 + n(13.*p)*0.42;
				float cloud = smoothstep(-0.025,0.075,tex.y-0.5) * (1. - smoothstep(.70,.95,tex.y)*.78) + smoothstep(0.1,0.24,0.5-tex.y);
				float sun = smoothstep(0.01,0.06,length((tex-vec2(0.55,0.56667))*vec2(2.67,1.)));
				vec2 coord = tex + vec2(.00086,.0023) * jiggle * cloud * sun;
				vec3 col = texture2D(painting, coord).rgb;
				vec3 ray = normalize(viewRay);
				// Ray intersection with the sea, 2 km below the flight deck.
				vec2 water = 2. * ray.xz / max(.06, -ray.y) - vec2(0., travel);
				vec2 swell = n(water * vec2(.018,.047));
				vec2 waves = n(water * vec2(.034,.184) + swell * .008);
				float foam = n(water * vec2(.19,.83) + waves * .004).r;
				float sea = smoothstep(.201,.266,-ray.y);
				float sparkle = smoothstep(.14,.33, foam * .62 + waves.r * .73 + swell.r * .25);
				float path = clamp(dot(ray.xz, vec2(.309,-.951)) / max(.001, length(ray.xz)), 0., 1.);
				col *= 1. + sea * (swell.g * .39 + waves.g * .55 + foam * .45);
				col += vec3(1.,.68,.34) * sparkle * sea * (.128 + 2.6 * pow(path, 60.));
				gl_FragColor = vec4(col,1.);
				#include <colorspace_fragment>
			}`,
	})
	material.addEventListener("dispose", () => { map.dispose(); noise.dispose() })
	const dome = new THREE.SphereGeometry(horizonRadius, 96, 48)
	const uv = dome.attributes.uv
	const equator = 1 - horizon / height - Math.asin(horizonLevel) * width / (height * 2 * Math.PI)
	for (let i = 0; i < uv.count; i++) uv.setXY(i, 1.25 - uv.getX(i), equator + (uv.getY(i) - 0.5) * width / (height * 2))
	const sky = new THREE.Mesh(dome, material)
	sky.position.y = 3
	sky.name = "wunder-horizon"
	sky.renderOrder = -100
	sky.add(buildClouds(clouds, travel))
	return sky
}
