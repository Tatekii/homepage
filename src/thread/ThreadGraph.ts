import type { LocalModelStatus } from "../sandbox/LocalModelClient"

export type ColorRole = "core" | "skill" | "tools" | "local" | "cloud"

export type ThreadNodeStatus = "idle" | "running" | "done" | "error"

export type StopReason = "tool_use" | "end_turn" | null

export type LoopPhase = "idle" | "context" | "reason" | "tool" | "end_turn"

export type StepMode = "run" | "step"

export type ModuleSlotId = "soc-core" | "context" | "vfs" | "sandbox" | "worker" | "scene"

export type ThreadMessageRole = "user" | "assistant" | "tool_result"

export interface LoopEvent {
	id: string
	iteration: number // 0 for user intake, 1..N for while(tool_use) iterations
	phase: "intake" | "reason" | "act" | "observe" | "final"
	messageRole: ThreadMessageRole
	stopReason?: StopReason
	moduleId: ModuleSlotId
	fromModule: ModuleSlotId
	toModule: ModuleSlotId
	direction: "in" | "out" | "self"
	badge: string
	title: string
	subtitle: string
	detail: string
	status: ThreadNodeStatus
	accentRole: ColorRole
	isError?: boolean
	latencyMs?: number
	generatedTokens?: number
	evaluatedOptions?: number
}

export interface RuntimeGate {
	sandbox: "idle" | "checking" | "ready" | "error"
	probe: "iframe" | "worker" | null
	sandboxProbe: { iframeMs: number; workerMs: number } | null
	sandboxDetail: string
	model: LocalModelStatus
	armed: boolean
}

export function toLoopPhase(ev: LoopEvent): LoopPhase {
	switch (ev.phase) {
		case "intake":
			return "context"
		case "reason":
			return "reason"
		case "act":
		case "observe":
			return "tool"
		case "final":
			return "end_turn"
	}
}
