type Vec3Tuple = [number, number, number]

export interface CommandView {
	id: string
	eye: Vec3Tuple
	target: Vec3Tuple
	fov: number
	aspect: number
}

const views: CommandView[] = [
	{ id: "hall", eye: [23.9, 8.85, -4.75], target: [0.35, 4.85, 2.42], fov: 25.5, aspect: 1024 / 407 },
	{ id: "gallery", eye: [-6.66, 2.20, 0.64], target: [-9.12, 2.02, 4.45], fov: 65, aspect: 5 / 3 },
	{ id: "magi", eye: [1.73, 2.61, 0.03], target: [0.05, 2.61, -3.15], fov: 24, aspect: 515 / 388 },
	{ id: "layout", eye: [-0.85, 40.4, 15], target: [-1.76, 2.3, -2.6], fov: 42.8, aspect: 421 / 591 },
	{ id: "consoles", eye: [-7.19, 1.20, 10.82], target: [-6.25, 1.17, 8.30], fov: 52, aspect: 1280 / 720 },
	{ id: "vice-bay", eye: [20.85, 13.91, -3.90], target: [6.44, 0.75, 8.50], fov: 13.83, aspect: 956 / 676 },
	{ id: "reverse", eye: [0, 8.08, -13.45], target: [0, 4.98, 4.1], fov: 36.5, aspect: 700 / 394 },
	{ id: "rear", eye: [1.65, 8.55, 4.65], target: [0, 3.25, -7.0], fov: 63, aspect: 5 / 3 },
	{ id: "profile", eye: [10.5, 10.5, -0.4], target: [0, 4.19, -8.38], fov: 44, aspect: 5 / 3 },
	{ id: "tower", eye: [2.5, 14.1, 3.5], target: [0.34, 3.55, -7.55], fov: 45, aspect: 736 / 1076 },
	{ id: "bridge-deck", eye: [4.9, 9.85, -2.70], target: [0, 5.98, -9.15], fov: 35, aspect: 1.55 },
	{ id: "lift", eye: [2.95, 8.08, -9.78], target: [0, 6.91, -13.39], fov: 44, aspect: 5 / 3 },
	{ id: "crew", eye: [-1.76, 6.43, -5.24], target: [0.10, 6.02, -6.42], fov: 30, aspect: 1.66 },
	{ id: "console-right", eye: [4.66, 1.65, 10.68], target: [5.88, 1.02, 8.69], fov: 42, aspect: 1.66 },
	{ id: "analysis-desk", eye: [1.8, 2.99, -1.33], target: [0.55, 2.48, -3.26], fov: 34, aspect: 1.66 },
	{ id: "bridge-axis", eye: [0, 10.23, -5.12], target: [0, 7.10, 4.32], fov: 42, aspect: 1218 / 728 },
]

export const COMMAND_VIEW_IDS = views.map(view => view.id)

export function getCommandView(id: string | null): CommandView {
	return views.find(view => view.id === id) ?? views[0]
}
