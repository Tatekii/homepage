import * as THREE from "three"
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js"

// A single pass over the bureau camera. The other scenes keep their cel shading.
export class BureauFilm {
	private readonly target = new THREE.WebGLRenderTarget(1, 1, {
		colorSpace: THREE.SRGBColorSpace, samples: 2, depthTexture: new THREE.DepthTexture(1, 1),
	})
	private readonly size = new THREE.Vector2()
	private readonly grade = new THREE.ShaderMaterial({
		depthTest: false, depthWrite: false,
		uniforms: {
			frame: { value: this.target.texture }, depth: { value: this.target.depthTexture },
			exterior: { value: false }, world: { value: new THREE.Matrix4() }, unproject: { value: new THREE.Matrix4() },
			size: { value: this.size }, focus: { value: 0 }, far: { value: 120 },
		},
		vertexShader: `
			varying vec2 st;
			void main() { st=uv; gl_Position=vec4(position.xy,0.,1.); }`,
		fragmentShader: `
			varying vec2 st;
			uniform sampler2D frame, depth;
			uniform vec2 size;
			uniform float focus, far;
			uniform bool exterior;
			uniform mat4 world, unproject;

			// Integrate scattered light only up to the first solid surface. This keeps
			// foreground silhouettes dark even with a bright opening directly behind.
			vec3 scatter(vec3 ray, float z, float jitter) {
				float span = min(z, exterior ? 110. : 30.);
				vec3 stepRay = ray * span / 8.;
				vec3 p = world[3].xyz + stepRay * jitter;
				float haze = 0.;
				for(int i=0;i<8;i++) {
					if(exterior){
						vec2 axis = p.xz - vec2(1.,-74.);
						axis.x += .095 * (30. - p.y);
						haze += exp(-dot(axis, axis * vec2(.006,.0016)));
					} else {
						vec3 axis = (p - vec3(0.,6.9,-11.)) * vec3(.22,.45,.21);
						haze += exp(-dot(axis,axis));
					}
					p += stepRay;
				}
				return haze * span / 8. * (exterior ? vec3(.0037,.0026,.00135) : vec3(.028,.00035,.0006));
			}

			float distanceAt(vec2 uv) {
				return .04 / (1.-texture2D(depth,uv).x * (1.-.04/far));
			}
			void main() {
				vec2 delta=st-.5;
				vec3 rand=fract(gl_FragCoord.xyx*vec3(.1031,.103,.0973));
				rand+=dot(rand,rand.yzx+33.33);
				float grain=fract((rand.x+rand.y)*rand.z);
				float z=distanceAt(st);
				vec3 base=texture2D(frame,st).rgb;
				vec3 glow=vec3(0.), field=vec3(0.);
				float contact=0.;
				float coc=focus*.013*smoothstep(1.04,2.7,z);
				for(int i=0;i<12;i++){
					float t=(float(i)+.5)/12.;
					float theta=2.39996*float(i)+6.28*grain;
					vec2 dir=vec2(cos(theta),sin(theta))*size.y/size;
					vec3 sampleRGB=texture2D(frame,st+dir*(.0015+t*t*.038)).rgb;
					glow+=max(sampleRGB-.17,vec3(0.))*max(max(sampleRGB.r,sampleRGB.g),sampleRGB.b);
					if(coc>0.) field+=texture2D(frame,st+dir*coc*sqrt(t)).rgb;
					float dz=z-distanceAt(st+dir*clamp(.078/z,.002,.045)*t);
					contact+=smoothstep(.012,.09,dz)*(1.-smoothstep(.11,.44,dz));
				}
				if(coc>0.) base=mix(base,field/12.,smoothstep(0.,.008,coc));
				base*=max(.28,1.-.084*contact);
				vec3 ray=mat3(world)*(unproject*vec4(2.*st-1.,1.,1.)).xyz;
				base+=scatter(ray,z,mix(.5,grain,.28));
				vec3 film=mix(base,vec3(dot(base,vec3(.175,.68,.145))),.105);
				film+=glow/12.*vec3(.32,.29,.28);
				float vignette=smoothstep(.05,.52,dot(delta,delta));
				film*=(exterior ? vec3(1.0,1.015,.955) : vec3(.965,.985,1.018))*(1.-.57*vignette);
				film=pow(max(film,0.),vec3(1.085,1.055,1.025))+vec3(.002,.0026,.004);
				// Fine grain is stable when the camera stops.
				gl_FragColor=vec4(film,1.);
				#include <colorspace_fragment>
				gl_FragColor.rgb+=(grain-.5)*.025;
			}`,
	})
	private readonly screen = new FullScreenQuad(this.grade)

	constructor(exterior = false) {
		this.grade.uniforms.exterior.value = exterior
	}

	render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, macro: boolean) {
		renderer.getDrawingBufferSize(this.size)
		this.size.multiplyScalar(Math.min(1, 1920 / this.size.x, 1440 / this.size.y)).floor()
		this.target.setSize(this.size.x, this.size.y)
		this.grade.uniforms.world.value = camera.matrixWorld
		this.grade.uniforms.unproject.value = camera.projectionMatrixInverse
		this.grade.uniforms.far.value = camera.far
		this.grade.uniforms.focus.value = macro ? 1 : 0
		renderer.setRenderTarget(this.target)
		renderer.render(scene, camera)
		renderer.setRenderTarget(null)
		this.screen.render(renderer)
	}

	dispose() {
		this.screen.dispose()
		this.grade.dispose()
		this.target.dispose()
	}
}
