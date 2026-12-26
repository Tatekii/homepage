import * as THREE from "three"

/** The cabinet rim holds the glass at its perimeter; only the face bows into the room. */
export function createTerminalGlass(width: number, height: number, signal: THREE.Texture, amber = false) {
	const face = new THREE.PlaneGeometry(width, height, 32, 16)
	const points = face.attributes.position
	for (let i = 0; i < points.count; i++) {
		const x = 2 * points.getX(i) / width, y = 2 * points.getY(i) / height
		points.setZ(i, 0.23 * (1 - x * x) * (1 - y * y))
	}
	face.computeVertexNormals()

	const material = new THREE.ShaderMaterial({
		fog: true, toneMapped: false,
		defines: amber ? { AMBER_CRT: 1 } : {},
		uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), signal: { value: signal } },
		vertexShader: `
			varying vec2 glassUv;
			varying vec3 point;
			varying vec3 facing;
			#include <fog_pars_vertex>
			void main() {
				glassUv = uv;
				point = (modelMatrix * vec4(position, 1.0)).xyz;
				facing = mat3(modelMatrix) * normal;
				vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
				gl_Position = projectionMatrix * mvPosition;
				#include <fog_vertex>
			}`,
		fragmentShader: `
			uniform sampler2D signal;
			varying vec2 glassUv;
			varying vec3 point;
			varying vec3 facing;
			#include <fog_pars_fragment>
			void main() {
				vec2 size = vec2(textureSize(signal, 0));
				vec2 p = glassUv * 2.0 - 1.0;
				vec2 raster = p * (vec2(1.018, 1.028) + vec2(0.022, 0.037) * p.yx * p.yx);
				vec2 sampleUv = raster * 0.5 + 0.5;

				// Finite beam width along a scanline. The wider phosphor halo uses the
				// live texture's existing mip chain, including while the visitor types.
				vec2 dx = vec2(1.25 / size.x, 0.0);
				vec3 left = texture2D(signal, sampleUv - dx).rgb;
				vec3 right = texture2D(signal, sampleUv + dx).rgb;
				vec3 beam = 0.56 * texture2D(signal, sampleUv).rgb
					+ vec3(0.27, 0.22, 0.17) * left + vec3(0.17, 0.22, 0.27) * right;
				vec3 halo = texture2D(signal, sampleUv, 2.25).rgb;

				// Suppress pitches smaller than two display pixels, including on raked views.
				float row = sampleUv.y * 156.0;
				float resolved = 1.0 - smoothstep(0.29, 0.51, fwidth(row));
				float scan = 0.88 + 0.17 * resolved * cos(6.2831853 * row);
				float grille = sampleUv.x * 470.0;
				float grilleWeight = 1.0 - smoothstep(0.25, 0.50, fwidth(grille));
				vec3 triad = 1.0 + 0.065 * grilleWeight * cos(6.2831853 * grille + vec3(0.0, 2.0944, 4.1888));

				// The phosphor image ends inside a softly rounded, unlit glass border.
				vec2 corner = (abs(raster) - 1.0) * vec2(size.x / size.y, 1.0) + 0.09;
				float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - 0.09;
				float feather = max(fwidth(edge), 0.006);
				float aperture = 1.0 - smoothstep(-feather, feather, edge);
				float falloff = 1.0 - 0.22 * dot(p * p, p * p);
				vec3 light = (0.86 * beam * scan * triad + 0.14 * halo) * falloff * aperture;
				#ifdef AMBER_CRT
					light = vec3(1.8, .61, .105) * dot(light, vec3(.30, .60, .10));
				#endif

				// Approximate the two luminous gallery bands in the coating. Their image
				// slides over the curved face as the eye moves, independent of the text.
				vec3 ray = reflect(normalize(point - cameraPosition), normalize(facing));
				float travel = (9.30 - sign(ray.x) * point.x) / max(abs(ray.x), 0.001);
				vec2 hit = point.yz + travel * ray.yz;
				float inHall = smoothstep(-15.0, -12.5, hit.y) * (1.0 - smoothstep(10.0, 12.0, hit.y));
				vec2 offsets = (hit.xx - vec2(2.06, 5.65)) / vec2(1.18, 0.50);
				vec2 bands = exp(-offsets * offsets);
				vec3 coating = vec3(0.004, 0.009, 0.012)
					+ inHall * dot(bands, vec2(0.55, 1.0)) * vec3(0.022, 0.037, 0.052);
				gl_FragColor = vec4(light + coating, 1.0);
				#include <colorspace_fragment>
				#include <fog_fragment>
			}`,
	})
	const glass = new THREE.Mesh(face, material)
	glass.name = "terminal-glass"
	return glass
}
