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
export const SCENES = ["nerv", "wunder", "control", "resonant"] as const
export type SceneLocation = typeof SCENES[number]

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
	location: SceneLocation
	nodes?: SceneNode[]
	renderer: "3d" | "2d"
	view: string
	camera: { eye: [number, number, number]; target: [number, number, number] } | null
	lift: "idle" | "up" | "open" | "down" | null
	cabin: { deckOffset: number; doorOpening: number } | null
	projection: string
	lighting: LightingMode | null
	crew: CrewReading[]
}

export type Vec3 = [number, number, number]
export type SceneValue = number | string | boolean | Vec3
export type SceneNode = {
	id: string
	kind: string
	fields: Record<string, SceneValue>
	children: number
}
export type SceneEdit =
	| { op: "list" | "undo" }
	| { op: "read" | "focus" | "remove"; id: string }
	| { op: "create"; shape: string; id: string; position: Vec3; color: string; size: number }
	| { op: "set" | "add" | "multiply"; id: string; field: string; value: SceneValue }

export type SceneAction =
	| { type: "switch"; location: SceneLocation }
	| { type: "edit"; edit: SceneEdit }
	| { type: "inspect"; path?: string }
	| { type: "lift" }
	| { type: "view"; id: string }
	| { type: "orbit"; degrees: number }
	| { type: "zoom"; factor: number }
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

/** Only serializable observations and actions cross the scene boundary. */
export interface ScenePort {
	getSceneSnapshot(): SceneSnapshot
	readScene(path?: string): Promise<SceneSnapshot | undefined>
	executeScene(action: SceneAction): Promise<SceneResult>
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
