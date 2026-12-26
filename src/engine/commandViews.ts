import { SCENES, type SceneLocation } from "./CommandStage"

type Vec3Tuple = [number, number, number]

export interface CommandView {
	id: string
	eye: Vec3Tuple
	target: Vec3Tuple
	fov: number
	aspect: number
	// Maximum orbit in degrees, pan and depth in scene units, and wide-angle FOV scale.
	range: [yaw: number, pitch: number, pan: number, travel: number, widen?: number]
}

const views: CommandView[] = [
	{ id: "hall", eye: [23.9, 8.85, -4.75], target: [0.35, 4.85, 2.42], fov: 25.5, aspect: 1024 / 407, range: [14, 6, 0.9, 2, 1.12] },
	{ id: "gallery", eye: [-6.66, 2.20, 0.64], target: [-9.12, 2.02, 4.45], fov: 65, aspect: 5 / 3, range: [14, 10, 0.2, 0.2] },
	{ id: "magi", eye: [1.73, 2.61, 0.03], target: [0.05, 2.61, -3.15], fov: 24, aspect: 515 / 388, range: [11, 2, 0.07, 0.08] },
	{ id: "layout", eye: [-0.85, 40.4, 15], target: [-1.76, 2.3, -2.6], fov: 42.8, aspect: 421 / 591, range: [4, 2, 0.45, 0.8, 1] },
	{ id: "consoles", eye: [-7.19, 1.20, 10.82], target: [-6.25, 1.17, 8.30], fov: 52, aspect: 1280 / 720, range: [5, 3, 0.055, 0.03] },
	{ id: "vice-bay", eye: [20.85, 13.91, -3.90], target: [6.44, 0.75, 8.50], fov: 13.83, aspect: 956 / 676, range: [16, 9, 0.8, 2] },
	{ id: "reverse", eye: [0, 8.08, -13.45], target: [0, 4.98, 4.1], fov: 36.5, aspect: 700 / 394, range: [15, 2, 0.05, 0.025] },
	{ id: "rear", eye: [1.65, 8.55, 4.65], target: [0, 3.25, -7.0], fov: 63, aspect: 5 / 3, range: [24, 12, 0.5, 0.6] },
	{ id: "profile", eye: [10.5, 10.5, -0.4], target: [0, 4.19, -8.38], fov: 44, aspect: 5 / 3, range: [3, 3, 0.1, 0.11, 1.06] },
	{ id: "tower", eye: [2.5, 14.1, 3.5], target: [0.34, 3.55, -7.55], fov: 45, aspect: 736 / 1076, range: [22, 15, 0.4, 0.8] },
	{ id: "bridge-deck", eye: [4.9, 9.85, -2.70], target: [0, 5.98, -9.15], fov: 35, aspect: 1.55, range: [18, 12, 0.35, 0.4] },
	{ id: "lift", eye: [2.95, 8.08, -9.78], target: [0, 6.91, -13.39], fov: 44, aspect: 5 / 3, range: [20, 14, 0.26, 0.4] },
	{ id: "crew", eye: [-1.76, 6.43, -5.24], target: [0.10, 6.02, -6.42], fov: 30, aspect: 1.66, range: [13, 10, 0.1, 0.1] },
	{ id: "console-right", eye: [4.66, 1.65, 10.68], target: [5.88, 1.02, 8.69], fov: 42, aspect: 1.66, range: [11, 6, 0.1, 0.08] },
	{ id: "analysis-desk", eye: [1.8, 2.99, -1.33], target: [0.55, 2.48, -3.26], fov: 34, aspect: 1.66, range: [11, 8, 0.1, 0.1] },
	{ id: "bridge-axis", eye: [0, 10.23, -5.12], target: [0, 7.10, 4.32], fov: 42, aspect: 1218 / 728, range: [35, 13, 0.6, 0.6] },
]

export const COMMAND_VIEW_IDS = views.map(view => view.id)

// The flight deck faces -Z. The captain and deputy share the raised platform.
const wunderViews: CommandView[] = [
	{ id: "bridge-deck", eye: [1.91, 5.94, 9.55], target: [-0.08, 4.665, 2.5], fov: 22.44, aspect: 1.7, range: [35, 10, 0.4, 0.6] },
	{ id: "panorama", eye: [0, 8.45, 7.49], target: [0, 3.04, -4.22], fov: 68, aspect: 1.53, range: [100, 13, 0.75, 0.8, 1.13] },
	{ id: "captain", eye: [0, 5.20, 2.075], target: [-0.43, 3.84, -4.02], fov: 72, aspect: 1.53, range: [2, 1, 0.01, 0, 1.07] },
	{ id: "helm", eye: [0.037, 1.325, -7.02], target: [0, 1.23, -7.92], fov: 71, aspect: 1.44, range: [8, 5, 0.01, 0, 1.08] },
	{ id: "assembly", eye: [12.8, 8.65, -10.7], target: [0, 1.62, 0.6], fov: 53, aspect: 1.5, range: [21, 12, 0.25, 0.35] },
	{ id: "stations", eye: [4.139, 2.57, -2.123], target: [3.393, 2.02, -2.584], fov: 53, aspect: 1.58, range: [9, 6, 0.03, 0.03] },
	{ id: "profile", eye: [-16.8, 8.25, -5.6], target: [0, 1.45, -0.52], fov: 31.7, aspect: 1.42, range: [13, 8, 0.25, 0.3] },
	{ id: "reverse", eye: [0, 4.95, -14.95], target: [0, 2.43, 1.3], fov: 48, aspect: 1.64, range: [45, 11, 0.5, 0.6] },
	{ id: "crew", eye: [0.073, 5.166, 1.547], target: [0.182, 5.094, 2.5], fov: 30.5, aspect: 2.35, range: [10, 6, 0.02, 0.03] },
	{ id: "watch", eye: [-0.57, 4.927, 2.383], target: [0.048, 5.021, 2.53], fov: 56.7, aspect: 2.3, range: [0, 0, 0, 0, 1] },
	{ id: "operator", eye: [-1.815, 3.77, -0.144], target: [-1.691, 3.434, 0.604], fov: 24.2, aspect: 2.35, range: [18, 12, 0.04, 0.04] },
	{ id: "shoulder", eye: [-5.41, 1.83, -2.084], target: [-3.7, 2.54, -1.68], fov: 21.8, aspect: 2.35, range: [8, 6, 0.05, 0.08] },
	{ id: "underdeck", eye: [-5.64, 2.49, 0.9], target: [-0.46, 4.65, 2.966], fov: 33, aspect: 1.38, range: [12, 8, 0.15, 0.2] },
	{ id: "lectern", eye: [-2.65, 6.4, 4.64], target: [0, 4.2, 2.33], fov: 52.7, aspect: 1.09, range: [24, 15, 0.25, 0.3] },
	{ id: "tower", eye: [0, 19.6, 4.7], target: [0, 1, -0.4], fov: 53, aspect: 0.91, range: [65, 13, 0.4, 0.4] },
	{ id: "pod-side", eye: [6.74, 2.74, -3.13], target: [3.61, 1.89, -1.96], fov: 38, aspect: 1.23, range: [25, 14, 0.21, 0.25] },
	{ id: "pod-front", eye: [3.58, 2.43, -5.22], target: [3.87, 1.84, -1.92], fov: 38, aspect: 1.23, range: [9, 5, 0.08, 0.08] },
]
// A longer shot keeps the centreline and the armature together in portrait.
const portraitDeck: CommandView = { id: "bridge-deck", eye: [0, 9.86, 10.6], target: [0, 3.1, -3.4], fov: 92, aspect: 0.55, range: [24, 6, 0.23, 0.25, 1.02] }

export const WUNDER_VIEW_IDS = wunderViews.map(view => view.id)

const streetViews: CommandView[] = [
	{ id: "manhattan", eye: [0, 2.1, 12], target: [0, 8, -25], fov: 60, aspect: 1.42, range: [6, 0.85, 0.26, 0.65, 1.1] },
	{ id: "inversion", eye: [-4, 19, -31], target: [-22, 46, -63], fov: 68, aspect: 1.35, range: [7, 7, 0.55, 1.1] },
	{ id: "checkpoint", eye: [1, 1.8, 7], target: [-5.3, 1.42, 0], fov: 48, aspect: 1.57, range: [13, 5, 0.26, 0.28] },
	{ id: "avenue", eye: [0, 1.42, -13], target: [0, 5.2, -58], fov: 57, aspect: 1.53, range: [5, 0.55, 0.15, 0.5] },
	{ id: "relay", eye: [-3.05, 1.57, 3.83], target: [-3.72, 1.08, 2.4], fov: 48, aspect: 1.5, range: [13, 7, 0.07, 0.09] },
	{ id: "gallery", eye: [10.9, 14.8, 16.6], target: [-2, 2, -8], fov: 60, aspect: 1.42, range: [0.8, 1.5, 0.08, 0.09, 1.08] },
	{ id: "reverse", eye: [1.5, 1.61, -8], target: [0, 2.5, 4], fov: 68, aspect: 1.51, range: [12, 4, 0.22, 0.32] },
]
const portraitStreet: CommandView = { id: "manhattan", eye: [0, 2.5, 14], target: [0, 10, -25], fov: 86, aspect: 0.55, range: [6, 0.85, 0.26, 0.65, 1.1] }

// Keep the barrier guard and the operators together in a phone-width frame.
const portraitCheckpoint: CommandView = { id: "checkpoint", eye: [1, 1.8, 7], target: [-5.4, 1.5, 2.35], fov: 66, aspect: 0.65, range: [10, 5, 0.21, 0.25, 1.14] }

const bureauViews: CommandView[] = [
	{ id: "communications", eye: [0, 1.95, 11.63], target: [0, 2.55, -8], fov: 55, aspect: 1.52, range: [10, 3, 0.25, 0.12, 1.12] },
	{ id: "hotline", eye: [0.295, 1.332, 8.72], target: [0, 1.055, 8.05], fov: 33, aspect: 1.44, range: [22, 9, 0.055, 0.05] },
	{ id: "switchboard", eye: [2.74, 1.4, 7.68], target: [3.38, 1.06, 6.34], fov: 42, aspect: 1.5, range: [25, 12, 0.11, 0.14] },
	{ id: "mailroom", eye: [-1.33, 2.14, 2.98], target: [-5, 2, -2.2], fov: 55, aspect: 1.53, range: [9, 6, 0.15, 0.15] },
	{ id: "gallery", eye: [-6.33, 6.65, 9.82], target: [0, 1.76, -0.29], fov: 62, aspect: 1.57, range: [4, 3, 0.12, 0.1] },
	{ id: "reverse", eye: [-0.37, 2.93, -5.49], target: [0.3, 1.9, 6.2], fov: 65, aspect: 1.51, range: [8, 4, 0.2, 0.24] },
	{ id: "threshold", eye: [0, 1.61, 0.22], target: [0, 4.2, -11], fov: 60, aspect: 1.53, range: [9, 4, 0.22, 0.2] },
]
const portraitBureau: CommandView = { id: "communications", eye: [0, 1.97, 11.75], target: [0, 3.1, -8], fov: 80, aspect: 0.59, range: [10, 3, 0.25, 0.12, 1.12] }
export const VIEW_IDS = { nerv: COMMAND_VIEW_IDS, wunder: WUNDER_VIEW_IDS, control: bureauViews.map(v => v.id), resonant: streetViews.map(v => v.id) }
export const SCENE_TITLES = { nerv: "NERV · Tactical command room", wunder: "AAA Wunder · Battle bridge", control: "Oldest House · Communications", resonant: "Manhattan · West Incursion" }

export function nextScene(location: SceneLocation): SceneLocation {
	return SCENES[(SCENES.indexOf(location) + 1) % SCENES.length]
}

export function getCommandView(id: string | null, location: SceneLocation = "nerv", portrait = false): CommandView {
	if (portrait && location === "wunder" && (!id || id === "bridge-deck")) return portraitDeck
	if (portrait && location === "resonant" && (!id || id === "manhattan")) return portraitStreet
	if (portrait && location === "resonant" && id === "checkpoint") return portraitCheckpoint
	if (portrait && location === "control" && (!id || id === "communications")) return portraitBureau
	const options = { nerv: views, wunder: wunderViews, control: bureauViews, resonant: streetViews }[location]
	return options.find(view => view.id === id) ?? options[0]
}
