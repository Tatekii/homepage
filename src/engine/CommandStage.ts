import type { TraceSnapshot } from "../agent/AgentSimulator"

export interface StageCallbacks {
	onTraceUpdate?(snapshot: TraceSnapshot): void
	onContextLost?(): void
}

export interface CommandStage {
	start(): void
	showView(id: string): boolean
	callLift(): boolean
	resetCamera(): void
	dispose(): void
}
