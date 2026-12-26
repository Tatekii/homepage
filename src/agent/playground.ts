import { PORTFOLIO_TARGETS } from "../config/identity"
import { CREW_GROUPS, CREW_TASKS, LIGHTING_MODES, PROJECTION_LAYERS, SCENES, type SceneAction, type SceneLocation } from "../engine/CommandStage"
import { VIEW_IDS, nextScene } from "../engine/commandViews"
import type { PortfolioContext, PortfolioRequest } from "../sandbox/BrowserSandbox"

export type Operation =
	| { kind: "read"; request: PortfolioRequest }
	| { kind: "scene"; action: SceneAction }
	| { kind: "radio" | "calculate" | "repair" }
	| { kind: "reply"; text: string }
	| { kind: "clarify"; text: string; options: Option[] }

export interface Option {
	id: string
	title: string
	examples: string[]
}

type Infer = (label: string, options: Option[], request?: string) => Promise<{ text: string; alternatives?: string[] }>

const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]
const numerals = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]

function positionOf(index: number, zh: boolean) {
	return zh ? "第" + (numerals[index] ?? index + 1) + "个" : "the " + (ordinals[index] ?? "number " + (index + 1))
}

// Parse a tool argument, never an intent. SmolLM2 decides whether a
// request refers to the list. The sandbox's order decides its destination.
function listIndex(prompt: string): number {
	const digits = prompt.match(/\d+/)
	if (digits) return Number(digits[0]) - 1
	const chinese = prompt.match(/第\s*([一二两三四五六七八九十]+)/u)
	if (chinese) return numerals.indexOf(chinese[1] === "两" ? "二" : chinese[1])
	const words = prompt.toLowerCase().split(/[^a-z]+/)
	return ordinals.findIndex(word => words.includes(word))
}

// The skill supplies complete example utterances. Only identifiers bound to
// real room controls or to the current public catalog can produce a tool call.
function skillOptions(guide: string, zh: boolean): Option[] {
	return guide.split("\n").filter(line => line.startsWith("| ")).slice(2).map(row => {
		const [, id, english, chinese] = row.split("|").map(cell => cell.trim())
		const examples = (zh ? chinese : english).split(" / ")
		const title = id === "keep" ? (zh ? "保持现状" : "Skip this action")
			: id === "unknown" ? (zh ? "都不是" : "Something else")
			: examples[0].charAt(0).toUpperCase() + examples[0].slice(1)
		return { id, title, examples }
	})
}

function portfolioOptions(portfolio: PortfolioContext, zh: boolean) {
	const options: Option[] = []
	for (const [id, item] of Object.entries(PORTFOLIO_TARGETS)) {
		const name = item.label
		const open = zh ? ["打开" + name, "访问你的 " + name] : ["open " + name, "visit your " + name]
		if (id === "github") open.push(...(zh ? ["去你的 GitHub"] : ["go to your GitHub", "take me to your GitHub"]))
		if (id === "blog") open.push(...(zh ? ["打开你的博客", "看看你的博客"] : ["open your blog", "show me your blog"]))
		if ("summary" in item) {
			const describe = zh ? ["介绍一下" + name, "我想了解做" + item.topicZh + "的那个项目"]
				: ["tell me about " + name, "tell me more about the " + item.topic + " app"]
			for (const technology of item.stack) {
				describe.push(zh ? "看看你用 " + technology + " 做的项目" : "show me a project built with " + technology)
			}
			const email = [zh ? "写邮件聊聊 " + name : "email you about " + name]
			if (portfolio.selected?.id === id) {
				email.push(...(zh ? ["我想给你写邮件聊聊这个项目", "写邮件讨论刚才那个作品"]
					: ["I want to email you about this project", "email you about it", "let's discuss it over email"]))
			}
			if (portfolio.projects.at(-1)?.id === id) {
				open.push(zh ? "打开最后一个" : "open the last one")
				describe.push(zh ? "介绍最后一个" : "tell me about the last one")
			}
			options.push({ id: "project:" + id, title: name, examples: describe })
			options.push({ id: "email:" + id, title: zh ? "写邮件聊 " + name : "Email about " + name, examples: email })
		}
		options.push({ id: "open:" + id, title: (zh ? "打开 " : "Open ") + name, examples: open })
	}
	return options
}

const crewGroups = (field: boolean) => [
	["all", "everyone", "全员"],
	["watch", field ? "the checkpoint guards" : "the officers on watch", field ? "警戒员" : "值班指挥官"],
	["chart", field ? "the survey team" : "the chart table team", field ? "测绘员" : "舰桥图桌小组"],
	["service", field ? "the patrol" : "the maintenance technicians", field ? "巡逻员" : "维修技术员"],
	["console", "the operators", "操作员"],
] as const

export async function nextPlaygroundAction(
	guide: string, portfolio: PortfolioContext, prompt: string, infer: Infer, selected?: string, pending?: Option[],
	location: SceneLocation = "nerv",
): Promise<Operation> {
	const zh = /\p{Script=Han}/u.test(prompt)
	const menu = skillOptions(guide, zh)
	const targets = portfolioOptions(portfolio, zh)
	const current = portfolio.selected
	const clarify = (text: string, options: Option[]): Operation => ({ kind: "clarify", text, options })
	const help = zh
		? "试试「带我去曼哈顿」「带我去太古屋」「切换到奇迹号」「回到指挥室」或「看看你的项目」。你也可以让我调整镜头、灯光和显示器。"
		: "Try “Take me to Manhattan”, “Take me to the Oldest House”, “Board the Wunder”, “Back to NERV” or “Show me your projects”. I can also adjust the camera, lights and displays."
	const unknown = zh ? "我没能确定这条请求要做什么。" : "I couldn’t identify an action for that request. "
	const options = [...menu, ...targets]
	if (!pending && portfolio.projects.length) {
		const numbered = menu.find(item => item.id === "project:index")
		for (const [i] of portfolio.projects.entries()) numbered?.examples.push(positionOf(i, zh) + (zh ? "" : " one"), String(i + 1))
	}
	if (!current) {
		options.push({ id: "email:choose", title: zh ? "选择邮件讨论的项目" : "Choose a project for the email",
			examples: zh ? ["给你写邮件聊聊这个项目"] : ["email you about this project", "I'd like to email you about this project", "email you about it"] })
	}
	// A short spoken reply can refer to an offered item. Keep other tools
	// available so changing the subject never requires dismissing a menu.
	for (const [i, previous] of (pending ?? []).entries()) {
		let option = options.find(item => item.id === previous.id)
		if (!option) {
			option = { ...previous, examples: [...previous.examples] }
			options.push(option)
		}
		const item = previous.id.split(":")[1]
		const name = PORTFOLIO_TARGETS[item as keyof typeof PORTFOLIO_TARGETS]?.label
		if (name) option.examples.push(name)
		option.examples.push(positionOf(i, zh) + (zh ? "" : " one"))
	}
	// Match the same direction regardless of angle. Only the original prompt
	// supplies the value for the actual camera movement.
	const intent = prompt.replace(/\d+(?:\.\d+)?\s*(?:degrees?\b|°|度)/gi, zh ? "45度" : "45 degrees")
	const result = selected ? { text: selected } : await infer("Understanding request", options, intent)
	if (!result.text && result.alternatives?.length) {
		const candidates = result.alternatives.flatMap(id => options.filter(item => item.id === id))
		return clarify(zh ? "你指的是哪一项？" : "Which did you mean?", candidates)
	}
	const [tool, parameter, group] = result.text.split(":")
	let argument = parameter
	if (parameter === "index") {
		if (!portfolio.projects.length) return { kind: "read", request: { command: "projects" } }
		const project = portfolio.projects[listIndex(prompt)]
		if (!project) {
			const list = portfolio.projects.map((item, i) => (i + 1) + ". " + item.label).join("\n")
			return { kind: "reply", text: (zh ? "没有找到这个序号。当前列表是" : "That number is outside the current list.") + "\n" + list }
		}
		argument = project.id
	}
	switch (tool) {
		case "help": return { kind: "reply", text: help }
		case "keep": return { kind: "reply", text: zh ? "已保持现状。" : "I left things as they were." }
		case "radio": case "calculate": case "repair": return { kind: tool }
		case "profile": case "projects": case "experience": case "contact": case "scan":
			return { kind: "read", request: { command: tool } }
		case "list": case "undo": return { kind: "scene", action: { type: "edit", edit: { op: tool } } }
		case "inspect": case "lift": return { kind: "scene", action: { type: tool } }
		case "switch": {
			const target = argument === "toggle" ? nextScene(location) : SCENES.find(id => id === argument)
			if (target) return { kind: "scene", action: { type: "switch", location: target } }
			return { kind: "reply", text: unknown + help }
		}
		case "orbit": {
			const degrees = Number(prompt.match(/\d+(?:\.\d+)?/)?.[0] ?? 30)
			return { kind: "scene", action: { type: "orbit", degrees: argument === "left" ? -degrees : degrees } }
		}
		case "zoom": {
			const multiplier = prompt.match(/([一二两三四五六七八九十])倍/u)?.[1]
			const factor = multiplier ? numerals.indexOf(multiplier === "两" ? "二" : multiplier) + 1
				: Number(prompt.match(/\d+(?:\.\d+)?/)?.[0] ?? 1.5)
			return { kind: "scene", action: { type: "zoom", factor: argument === "out" ? 1 / factor : factor } }
		}
		case "view":
			if (argument === "reset" || argument === "next" || SCENES.some(id => VIEW_IDS[id].includes(argument)))
				return { kind: "scene", action: { type: "view", id: argument } }
			return { kind: "reply", text: unknown + help }
		case "lighting": {
			const mode = LIGHTING_MODES.find(mode => mode === argument)
			if (mode) return { kind: "scene", action: { type: "lighting", mode } }
			return clarify(zh ? "想要怎样的照明？" : "How should I set the lights?", menu.filter(item => item.id.startsWith("lighting:")))
		}
		case "projection": {
			const layer = PROJECTION_LAYERS.find(layer => layer === argument)
			if (layer) return { kind: "scene", action: { type: "projection", layer } }
			return clarify(zh ? "显示哪一层投影？" : "Which layer should I show?", menu.filter(item => item.id.startsWith("projection:")))
		}
		case "crew": {
			if (location === "control") {
				return { kind: "reply", text: zh ? "通信中心没有可调度的人员。可以在曼哈顿检查站、NERV 或奇迹号分配任务。"
					: "No crew are on duty in Communications. You can assign tasks at the Manhattan checkpoint, at NERV or aboard the Wunder." }
			}
			const task = CREW_TASKS.find(task => task === argument)
			if (!task) return clarify(zh ? "安排什么任务？" : "What should the crew do?", menu.filter(item => item.id.startsWith("crew:")))
			const teams = crewGroups(location === "resonant").map(([id, en, cn]) => {
				const examples = zh ? ["让" + cn + "报告", "让" + cn + "汇报", "让" + cn + "工作", cn] : ["have " + en + " report", "ask " + en + " to work", en]
				if (id === "all") examples.push(...(zh ? ["让大家汇报", "让全体人员报告情况", "让所有人工作", "让全员回到工作岗位", "让大家站岗", "恢复自动值班"]
					: ["have the crew report", "put the crew to work", "put everyone on watch", "resume normal duties"]))
				return { id: "crew:" + task + ":" + id, title: zh ? cn : en, examples }
			})
			const team = group ?? (await infer("Choose crew group", teams)).text.split(":")[2]
			const target = team === "all" ? team : CREW_GROUPS.find(id => id === team)
			if (!target) return clarify(zh ? "安排哪一组？" : "Which crew group?", teams)
			return { kind: "scene", action: { type: "crew", task, group: target } }
		}
		case "email":
			if (argument === "choose") return clarify(zh ? "想聊哪个项目？" : "Which project is the email about?",
				targets.filter(item => item.id.startsWith("email:")))
			return { kind: "read", request: { command: "email", project: argument } }
		case "project": case "open": {
			const target = argument ?? current?.id
			if (target) return { kind: "read", request: { command: tool, target } }
			const choices = targets.filter(item => item.id.startsWith(tool + ":"))
			return clarify(zh ? "你指的是哪个项目或链接？" : "Which destination did you mean?", choices)
		}
		default: return { kind: "reply", text: unknown + help }
	}
}
