import type { TraceSnapshot } from "../agent/AgentSimulator"
import type { TerminalScreen } from "../ui/terminal"

export const CREW_GROUPS = ["watch", "chart", "service", "console"] as const
export const CREW_TASKS = ["auto", "operate", "report", "observe"] as const
export const PROJECTION_LAYERS = ["all", "grid", "diamond", "heat", "traffic"] as const
export const LIGHTING_MODES = ["normal", "work", "dim"] as const
export type CrewGroup = typeof CREW_GROUPS[number]
export type CrewTask = typeof CREW_TASKS[number]
export type ProjectionLayer = typeof PROJECTION_LAYERS[number]
export type LightingMode = typeof LIGHTING_MODES[number]

export interface CrewReading {
	group: CrewGroup
	task: CrewTask
	count: number
	working: number
	reporting: number
	observing: number
	walking: number
}

export interface SceneSnapshot {
	renderer: "3d" | "2d"
	view: string
	camera: { eye: [number, number, number]; target: [number, number, number] } | null
	lift: "idle" | "up" | "open" | "down" | null
	cabin: { deckOffset: number; doorOpening: number } | null
	projection: ProjectionLayer
	lighting: LightingMode | null
	crew: CrewReading[]
}

export type SceneAction =
	| { type: "inspect" | "lift" }
	| { type: "view"; id: string }
	| { type: "crew"; group: CrewGroup | "all"; task: CrewTask }
	| { type: "projection"; layer: ProjectionLayer }
	| { type: "lighting"; mode: LightingMode }

export interface SceneResult {
	ok: boolean
	text: string
	scene: SceneSnapshot
}

export interface StageCallbacks {
	readTerminal?(): TerminalScreen
	onTraceUpdate?(snapshot: TraceSnapshot): void
	onContextLost?(): void
}

export interface CommandStage {
	start(): void
	getSceneSnapshot(): SceneSnapshot
	executeScene(action: SceneAction): SceneResult
	showView(id: string): boolean
	callLift(): boolean
	resetCamera(): void
	dispose(): void
}
