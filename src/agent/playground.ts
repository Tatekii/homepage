import type { PortfolioRequest } from "../sandbox/BrowserSandbox"

export type Operation =
	| { kind: "read"; request: PortfolioRequest }
	| { kind: "view"; id: string }
	| { kind: "lift" | "brief" | "radio" | "help" }

export interface Choice {
	key: string
	description: string
	prior?: number
	action: Operation
}

export function playgroundChoices(prompt: string, language: "zh" | undefined, resolved?: PortfolioRequest): Choice[] {
	const read = (key: string, description: string, request: PortfolioRequest): Choice =>
		({ key, description, action: { kind: "read", request: { ...request, language } } })
	const choices: Choice[] = [
		read("list", "List all portfolio projects / 项目列表 作品集 做过哪些项目", { command: "projects" }),
		read("bio", "Who is Siyn? 个人介绍", { command: "profile" }),
		read("career", "Work history, education / 履历", { command: "experience" }),
		read("contact", "Public contact details / 联系方式", { command: "contact" }),
		read("scan", "Test the sandbox isolation and worker / 检测沙箱", { command: "scan" }),
		{ key: "brief", description: "Recommend the best suitable project for a visitor interested in a topic, suggest one based on interests / 推荐 挑选 哪个适合", action: { kind: "brief" } },
		{ key: "radio", description: "Improvise a fictional bridge announcement / 广播 播报 通告 台词", action: { kind: "radio" } },
		{ key: "lift", description: "Call the bridge elevator / 呼叫电梯 升降机", action: { kind: "lift" } },
		{ key: "bridge", description: "Visit the command bridge / 舰桥 指挥塔 顶层", action: { kind: "view", id: "bridge-deck" } },
		{ key: "crew", description: "Watch the operators at work / 值班员 操作员 值班人员 NPC 同事", action: { kind: "view", id: "crew" } },
		{ key: "map", description: "Overhead view of the whole room / 俯瞰 俯视 鸟瞰", action: { kind: "view", id: "layout" } },
		{ key: "computer", description: "Visit the three MAGI computers / 主机 三台电脑 MAGI", action: { kind: "view", id: "magi" } },
		{ key: "help", description: "Clarify an unrelated or unclear request / 意图不明，询问访客", action: { kind: "help" } },
	]
	const help = choices[choices.length - 1]
	if (resolved && ["open", "email", "project"].includes(resolved.command)) {
		return [{ ...read("select", "Perform the explicitly requested " + resolved.command + " on the resolved reference", resolved), prior: 18 }, help]
	}
	// Shortlist by tool vocabulary before asking the small model to distinguish intents.
	const normalized = prompt.toLowerCase()
	const words = queryWords(prompt, language)
	const vocabulary = choices.map(choice => (choice.key + " " + choice.description).toLowerCase())
	const ranked = choices.filter(c => c !== help).map(choice => {
		const description = (choice.key + " " + choice.description).toLowerCase()
		let score = words.reduce((n, word) => {
			if (!description.includes(word)) return n
			const frequency = vocabulary.filter(entry => entry.includes(word)).length
			return n + Math.min(word.length, 5) / frequency
		}, 0)
		// Compact Chinese nouns can be segmented differently in a sentence and a tool description.
		for (const noun of description.match(/[\p{Script=Han}]{2,}/gu) ?? []) {
			if (normalized.includes(noun)) score += Math.min(noun.length, 5)
		}
		if (choice.action.kind === "read" && resolved?.command === choice.action.request.command) score += 3
		return { choice, score }
	}).sort((a,b) => b.score - a.score)
	const matches = ranked.filter(row => row.score > 0 && row.score >= ranked[0].score / 2).slice(0, 4)
	return matches.length ? [...matches.map(row => ({ ...row.choice, prior: 15 * row.score / ranked[0].score })), help] : choices
}

export const toolInstruction = "Classify the final visitor message using the closest tool description. Copy only the matching tool key."

export function queryWords(prompt: string, language?: "zh"): string[] {
	const terms = new Intl.Segmenter(language ?? "en", { granularity: "word" }).segment(prompt.toLowerCase())
	return Array.from(terms).filter(t => t.isWordLike && t.segment.length > 1 && !/^(an|in|on|the|would|you|your|to|what|which|帮我|一个|想看|我想)$/.test(t.segment)).map(t => t.segment)
}
