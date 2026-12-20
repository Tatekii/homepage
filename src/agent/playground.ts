import { PORTFOLIO_TARGETS } from "../config/identity"
import type { SceneAction } from "../engine/CommandStage"
import { COMMAND_VIEW_IDS } from "../engine/commandViews"
import type { PortfolioContext, PortfolioRequest } from "../sandbox/BrowserSandbox"
import type { SkillQuery } from "./skillSelection"

export type Operation =
	| { kind: "read"; request: PortfolioRequest }
	| { kind: "scene"; action: SceneAction }
	| { kind: "radio" | "calculate" | "repair" | "finish" }
	| { kind: "clarify"; kept?: true; text?: string; choice?: {label: string; options: string[]; titles?: readonly string[]; preserveOrder?: boolean} }

export interface PlannerContext {
	portfolio: PortfolioContext
	history: readonly string[]
	observations: readonly string[]
	executed?: readonly Operation[]
	scene?: string
	skillGuide?: string
	visitorChoice?: { label: string; option: string }
}
export type PlannerInference = (label: string, guide: string, query: SkillQuery, choices: readonly string[]) => Promise<string | null>

// These are the available operations, not patterns to match against the visitor's input.
// The model sees the complete menu. Parameters are selected from their own smaller domain.
type Menu = Record<string, readonly [string, string]>
const skills = {
	projects: ["List the author's portfolio and software projects. See what you have built.", "列出作者做过的项目，看看有哪些开源作品。"],
	project: ["Describe one particular project, or recommend the project that suits my interests.", "了解某一个具体项目，或按我的兴趣推荐最合适的作品。"],
	profile: ["Who are you? Tell me about the author, engineering skills and technical specialties.", "介绍一下作者本人，他是谁，擅长哪些技术。"],
	experience: ["Tell me about your career, past employers, jobs and education.", "介绍一下工作履历、曾任职的公司和教育经历。"],
	contact: ["Give me your public contact information or email address.", "查询作者的联系方式、邮箱地址。"],
	open: ["I want to visit a project's website or open its source repository in a browser tab.", "我要打开项目网站或代码仓库，在浏览器中访问那个链接。"],
	email: ["I would like to write the author an email or draft a collaboration message.", "我想给作者写封邮件，起草一封合作邮件。"],
	view: ["Take a tour; move the viewpoint to the bridge, look down at the entire floor or visit a crew workstation up close.", "移动镜头参观舰桥，从高空俯瞰房间布局，或近看人员和设备。"],
	inspect: ["Report the current state of the control room, the camera, elevator and crew.", "汇报指挥室此刻的状态，包括摄像机、电梯和人员现况。"],
	crew: ["Give an order to personnel: put a particular group to work, have them deliver a briefing, or make them stand watch.", "让值班人员或指定小组执行任务，做简报、报告情况、操作设备或站岗观察。"],
	projection: ["Select the visible data layer on the floating holographic screens.", "切换悬浮全息屏幕，选择展示哪种数据投影。"],
	lighting: ["Change the room illumination and the brightness of its lamps.", "调整室内照明，让房间的灯光更亮、更暗或恢复正常。"],
	lift: ["Call the bridge elevator car to the landing.", "呼叫舰桥的电梯，让升降机来接人。"],
	radio: ["Write a line of fictional dialogue for a bridge radio announcement.", "为舰桥值班员创作一句虚构的广播台词。"],
	scan: ["Inspect the browser sandbox isolation and verify the iframe and worker.", "检测浏览器沙箱的隔离状态，检查 iframe 和 Worker。"],
	calculate: ["Work out the numerical answer to an arithmetic expression or equation.", "计算一个算术表达式，求出数字运算的结果。"],
	repair: ["Run and diagnose the built-in broken profile script and repair its incorrect data field.", "运行并修复内置有缺陷的档案示例脚本，纠正错误字段。"],
	clarify: ["Outside this room and portfolio: general trivia, sports, weather, entertainment and news, unsupported or uncertain requests.", "与指挥室或作者档案无关的日常、新闻、体育、娱乐、常识问题，或不明确的请求。"],
} as const satisfies Menu

const views = {
	hall: ["The entire command hall seen from the side.", "从侧面远看整个大厅。"],
	layout: ["A bird's-eye plan looking down from the ceiling over the whole room.", "天花板上方的俯视，全厅的平面布局。"],
	"bridge-deck": ["Stand on the officers' upper command bridge and look at their chart table.", "指挥官所在的上层舰桥，站在战术图桌旁边。"],
	magi: ["The three MAGI computers and their front panels.", "三台 MAGI 主机及其仪表。"],
	crew: ["Visit the duty officers at their workstations and see the staff up close.", "靠近值班员，看看工作中的操作人员。"],
	lift: ["Look at the elevator doors from the landing.", "站在候梯区，观察电梯门。"],
	gallery: ["The side gallery walkways and windows.", "窗边的侧廊和走道。"],
	consoles: ["A front view of the working consoles.", "从正面近看控制台。"],
	"vice-bay": ["The auxiliary command stations at each side.", "看两侧的副指挥席。"],
	reverse: ["Look forward from behind the upper bridge.", "从上层舰桥背后向前看。"],
	rear: ["Look toward the tower from the rear of the hall.", "从大厅后方回望指挥塔。"],
	profile: ["A side profile of the bridge tower.", "指挥塔的侧面轮廓。"],
	tower: ["An elevated view of the command tower and the three analysis platforms.", "在高处近看指挥塔和三座分析席。"],
	"console-right": ["The right-hand console at close range.", "近看右侧副席控制台。"],
	"analysis-desk": ["The analysts' desks and readouts.", "近看分析席的桌面与仪表。"],
	"bridge-axis": ["Look along the low axis of the bridge toward the projections.", "沿着舰桥中轴低角度看全息投影。"],
} as const satisfies Menu

const lighting = { normal: ["Reset to the standard setting and undo earlier lighting changes.", "取消先前的改动，恢复默认照明设置。"], dim: ["Lower the lights for darkness or night duty.", "调暗照明，适合夜间值班。"], work: ["Increase brightness; switch on strong task lighting for better visibility.", "点亮工作灯，增加亮度，让人能看清物体。"] } as const
const projections = { all: ["All holographic layers together.", "显示全部全息图层。"], grid: ["The slanted coordinate grid.", "倾斜的坐标网格。"], diamond: ["The large diamond lattice.", "大型菱形网格。"], heat: ["The orange contour map or thermal layer.", "橙色等高线热图。"], traffic: ["The green traffic and communication terrain.", "绿色通讯流量地形。"] } as const
const crews = { all: ["Everyone on duty throughout the room.", "全体人员，所有值班员。"], watch: ["The officers on watch at the top.", "上层的值班指挥官。"], chart: ["The team at the bridge chart and tactical map.", "舰桥图桌边的战术小组。"], service: ["The technicians and service staff.", "检修技术员和维护人员。"], console: ["The operators seated at their consoles.", "坐在控制台前的操作员。"] } as const
const duties = { auto: ["Resume their standard routine.", "恢复自动值班。"], operate: ["Work at the station and operate the controls.", "回到岗位操作控制台。"], report: ["Deliver a status report or briefing.", "汇报情况，做简报。"], observe: ["Look up and observe, monitor the room.", "抬头观察，监视四周。"] } as const

const numerals = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]
const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]

function operationSkill(op: Operation): keyof typeof skills | null {
	if (op.kind === "read") return op.request.command
	if (op.kind === "scene") return op.action.type
	return op.kind === "finish" ? null : op.kind
}

export async function nextPlaygroundAction(request: string, context: PlannerContext, infer: PlannerInference): Promise<Operation> {
	const zh = /\p{Script=Han}/u.test(request)
	const language = zh ? 1 : 0
	const executed = context.executed ?? []
	const menu: Record<keyof typeof skills, readonly [string, string]> = { ...skills }
	if (context.portfolio.projects.length) {
		menu.open = ["Open one of the links I just listed. Open the first one, or another item by number or name.", "打开刚才列出的其中一个项目。打开第一个，或按其他编号、名称访问项目链接。"]
	}
	if (context.portfolio.selected) {
		menu.email = ["Write you an email about this project. Draft a message to discuss the project we just opened.", "我想给你写邮件聊聊这个项目，起草邮件讨论刚刚打开的作品。"]
	}
	const completed = executed.map(operationSkill).filter((key): key is keyof typeof skills => key !== null).map(key => menu[key][language])
	const guide = context.skillGuide ?? "Use the available control room and public portfolio tools. Clarify an uncertain request."
	const prior = (role: string) => context.history.filter(line => line.startsWith(role)).at(-1)?.slice(0, 100)
	const ordered = context.portfolio.projects.map((p, i) => `${i + 1} ${p.label}`).join(", ")
	const memory = [prior("user:"), prior("assistant:"), "Projects: " + ordered.slice(0, 120),
		"Selected: " + (context.portfolio.selected?.label ?? "none"), context.scene?.slice(0, 115),
		...context.observations.slice(-2).map(line => line.slice(0, 100))].filter(Boolean).join("\n")
	let clarify: Extract<Operation, { kind: "clarify" }> = { kind: "clarify" }
	const questions: Record<string, readonly [string,string]> = {
		"Choose next operation": ["What would you like to do?", "你想做什么？"],
		"Check requested action": ["Should I make this change or keep things as they are?", "你要执行这个操作，还是保持现状？"],
		"Confirm broadcast topic": ["Write a fictional announcement, assign a crew duty, or check the room?", "你想创作广播、让现场人员汇报，还是查看指挥室状态？"],
		"Choose camera position": ["Where should the camera go?", "你想从哪个机位看？"],
		"Choose illumination": ["How should the room be lit?", "灯光应调整到哪种状态？"],
		"Choose projection layer": ["Which holographic layer should be visible?", "要显示哪一层全息投影？"],
		"Choose crew group": ["Which crew should take the assignment?", "你想给哪组人员分配任务？"],
		"Choose crew duty": ["What would you like the crew to do?", "你想让这组人员做什么？"],
		"Resolve project reference": ["Which project do you mean?", "你指的是哪个项目？"],
		"Choose project reference": ["Which item in the list are you referring to?", "你指的是列表里的哪一项？"],
	}

	const titles: Record<string, readonly [string, string]> = {
		projects:["Project list","项目列表"], project:["Project details or recommendation","项目详情或推荐"], profile:["About the author","作者介绍"], experience:["Work and education","工作与教育经历"],
		contact:["Contact details","联系方式"], open:["Open a public link","访问项目链接"], email:["Draft an email","起草邮件"], view:["Change viewpoint","切换机位"], inspect:["Current room status","查看现场状态"],
		crew:["Assign a crew duty","分配人员任务"], projection:["Select a hologram","选择全息图层"], lighting:["Adjust lighting","调整照明"], lift:["Call the elevator","叫电梯"], radio:["Write an announcement","创作广播"],
		scan:["Check the sandbox","检查沙箱"], calculate:["Calculate","算术运算"], repair:["Diagnose the sample script","诊断示例脚本"], clarify:["Something else","其他请求"], finish:["Finish this task","本次任务已完成"],
		proceed:["Make the change","执行操作"], preserve:["Keep current settings","保持现状"], ask:["Just asking","只想了解"],
		normal:["Normal lighting","正常照明"], work:["Work lights","工作照明"], dim:["Dim lighting","调暗照明"], auto:["Routine","日常值班"], operate:["Operate instruments","操作仪器"], report:["Report","汇报"], observe:["Observe","观察"],
		all:["All","全部"], watch:["Watch officers","值班指挥官"], chart:["Chart table team","图桌小组"], console:["Console operators","控制台人员"], service:["Maintenance team","检修人员"],
		grid:["Coordinate grid","坐标网格"], diamond:["Diamond lattice","菱形栅格"], heat:["Contour map","等高热图"], traffic:["Traffic map","通讯流量"], general:["General draft","普通邮件"], unknown:["Another project","其他项目"],
	}
	let requestedAction = ""
	let sequence = false
	async function choose<M extends Menu>(label: string, menu: M, plan = false): Promise<keyof M & string | null> {
		const entries = Object.entries(menu)
		const options = entries.map(([, d]) => d[language])
		const query: SkillQuery = { request, context: label === "Check requested action" ? memory + "\nProposed: " + requestedAction : memory, completed: plan ? completed : [], zh, plan, strict: true, finish: menu.finish?.[language], sequence: plan && sequence, authorize: menu.proceed?.[language] ?? menu.radio?.[language] }
		const names = entries.map(([key]) => titles[key]?.[language] ?? PORTFOLIO_TARGETS[key as keyof typeof PORTFOLIO_TARGETS]?.label ?? key)
		const subject = requestedAction
		const order = sequence && plan ? (completed.length ? ["Which operation comes next?", "接下来要执行哪项操作？"] : ["Which operation should come first?", "你希望先执行哪项操作？"]) : null
		clarify = { kind: "clarify", text: (subject ? subject + " · " : "") + (order ?? questions[label])?.[language], choice: { label, options, titles: names, preserveOrder: label === "Choose project reference" } }
		const result = await infer(label, guide, query, options)
		return result ? entries.find(([, d]) => d[language] === result)?.[0] ?? null : null
	}

	async function confirm(operation: Operation, subject: string): Promise<Operation> {
		requestedAction = subject
		let options: Record<"proceed" | "preserve" | "ask", readonly [string, string]> = {
			proceed: [subject + ". Change it to this setting now; the visitor asked to proceed.", subject + "。访客要求现在执行这个操作，改变现状。"],
			preserve: [subject + ". Keep the current setting exactly as it is. The visitor does not want this change.", subject + "。访客希望维持当前设置，不要执行这项更改。"],
			ask: [subject + ". The visitor asks a question or wants a different setting.", subject + "。访客只是在提问，或者期望另一种设置。"],
		}
		if (operation.kind === "read") {
			const opening = operation.request.command === "open"
			options = opening ? {
				proceed: ["Please open that one. Visit its link in a browser tab.", "请打开那个项目，在浏览器中访问链接。"],
				preserve: ["Leave the link closed. I do not want to open it.", "不要打开链接，我不想访问它。"],
				ask: ["Only tell me about the item or show me a different one.", "只想了解这个项目，或者换一个。"],
			} : {
				proceed: ["I want to write you an email. Start a draft so we can discuss it.", "我想给你写邮件聊聊这个项目，帮我打开草稿。"],
				preserve: ["Don't compose an email. Leave the mail app closed.", "不用写邮件，不要打开邮件草稿。"],
				ask: ["I just need the address or have a different question.", "我只是想知道邮箱地址，或者有其他问题。"],
			}
			questions["Check requested action"] = opening ? ["Open this link?", "打开这个链接吗？"] : ["Prepare this draft?", "起草这封邮件吗？"]
			titles.proceed = opening ? ["Open the link", "打开链接"] : ["Prepare the draft", "起草邮件"]
			titles.preserve = ["Skip", "跳过"]
			titles.ask = ["Something else", "其他请求"]
		}
		const permission = await choose("Check requested action", options)
		if (!permission) return clarify
		if (permission !== "proceed") return { kind: "clarify", kept: true, text: zh ? "已保持现状。" : "I left things as they were." }
		return operation
	}
	const title = (id: string) => titles[id]?.[language] ?? id

	const wordCount = Array.from(new Intl.Segmenter(zh ? "zh" : "en", { granularity: "word" }).segment(request)).filter(s => s.isWordLike).length
	if (wordCount >= 7) {
		const shapes = zh
			? ["只办一件事，可能带有位置、对象或编号。", "请先办一件事，然后还要执行另一项独立的任务。"]
			: ["A single request about one item, possibly specified by number or location.", "Multiple separate actions in sequence: carry out the first request and then do another task."]
		if (context.portfolio.selected) shapes.push(menu.email[language])
		if (context.portfolio.projects.length) shapes.push(menu.open[language])
		const shape = await infer("Check task sequence", "", { request, context: "", completed: [], zh, strict: true }, shapes)
		sequence = shape === shapes[1]
	}
	const finish = ["Everything requested has been done. No further operation is needed.", "请求的事项已经办完，无需继续操作。"] as const
	let skill = completed.length
		? await choose("Choose next operation", { ...menu, finish }, true)
		: await choose("Choose next operation", menu, true)
	if (!skill || skill === "clarify") return clarify
	if (skill === "finish") return { kind: "finish" }

	if (skill === "radio") {
		const scope = await choose("Confirm broadcast topic", {
			radio: ["The visitor requests invented dialogue to broadcast over the ship's intercom.", "访客希望创作一段虚构的舰上广播台词。"],
			crew: ["Assign a real duty to the operators, for example delivering their report to the bridge.", "向现场的小组分配真实任务，例如让操作员向上级汇报。"],
			inspect: ["Read the current status of the crew and the room.", "查阅人员和指挥室目前的实际状态。"],
			clarify: ["An ordinary question about the outside world or its facts. No fictional writing requested.", "访客在询问外部世界的事实，不是在要求创作台词。"],
		})
		if (scope === "radio") return { kind: "radio" }
		if (scope !== "crew" && scope !== "inspect") return clarify
		skill = scope
	}
	if (skill === "calculate" || skill === "repair") return { kind: skill }
	if (skill === "inspect") return { kind: "scene", action: { type: "inspect" } }
	if (skill === "lift") return confirm({ kind: "scene", action: { type: "lift" } }, title(skill))
	if (skill === "view") {
		const available = Object.fromEntries(Object.entries(views).filter(([id]) => COMMAND_VIEW_IDS.includes(id)))
		const id = await choose("Choose camera position", available)
		return id ? confirm({ kind: "scene", action: { type: "view", id } }, title("view") + " · " + title(id)) : clarify
	}
	if (skill === "lighting") {
		const mode = await choose("Choose illumination", lighting)
		return mode ? confirm({ kind: "scene", action: { type: "lighting", mode } }, title("lighting") + " · " + title(mode)) : clarify
	}
	if (skill === "projection") {
		const layer = await choose("Choose projection layer", projections)
		return layer ? confirm({ kind: "scene", action: { type: "projection", layer } }, title("projection") + " · " + title(layer)) : clarify
	}
	if (skill === "crew") {
		const group = await choose("Choose crew group", crews)
		if (!group) return clarify
		const subject = crews[group]
		const contextualDuties = Object.fromEntries(Object.entries(duties).map(([key, d]) => [key, [
			subject[0] + " Their assignment: " + d[0], subject[1] + " 任务：" + d[1],
		] as const])) as Record<keyof typeof duties, readonly [string, string]>
		const task = await choose("Choose crew duty", contextualDuties)
		return group && task ? confirm({ kind: "scene", action: { type: "crew", group, task } }, title(group) + " · " + title(task)) : clarify
	}
	if (skill !== "project" && skill !== "open" && skill !== "email") return { kind: "read", request: { command: skill } }

	requestedAction = title(skill)
	let pickedTarget = false
	let referenced: string | undefined
	if (context.portfolio.projects.length) {
		const refs: Record<string, readonly [string, string]> = {}
		for (const [i, p] of context.portfolio.projects.entries()) {
			const key = "position-" + i
			refs[key] = [`The ${ordinals[i] ?? "number " + (i + 1)} project, number ${i + 1}.`, `第${numerals[i] ?? i + 1}个项目，第${i + 1}个。`]
			titles[key] = [p.label, p.label]
		}
		refs.last = ["The last project in the list.", "列表中最后一个项目。"]
		if (context.portfolio.selected) {
			const selected = context.portfolio.selected.label
			refs.current = skill === "email"
				? ["An email about this project, the one we just opened: " + selected, "写邮件聊聊这个项目，就是刚才打开的 " + selected]
				: ["This same project that we just discussed: " + selected, "这个项目，刚才说过的 " + selected]
		}
		refs.named = ["A project identified by its name, topic or what it does.", "通过具体名称、功能特点或兴趣选择项目。"]
		refs.unknown = ["None of those projects. No particular item was specified.", "没有指明与哪个项目有关，或不在上面的列表里。"]
		titles.last = ["Last project", "最后一个"]; titles.current = ["Previously selected project", "刚才选中的项目"]; titles.named = ["By name or subject", "按名称或主题选择"]
		const which = await choose("Choose project reference", refs)
		if (!which) return clarify
		if (which === "current") {
			if (!context.portfolio.selected) return clarify
			referenced = context.portfolio.selected.id
		} else if (which === "last") referenced = context.portfolio.projects.at(-1)!.id
		else if (which.startsWith("position-")) {
			referenced = context.portfolio.projects[Number(which.slice(9))].id
			pickedTarget = context.visitorChoice?.label === "Choose project reference" && context.visitorChoice.option === refs[which][language]
		}
	}
	const targets: Record<string, readonly [string, string]> = {}
	for (const [id, p] of Object.entries(PORTFOLIO_TARGETS)) {
		if (!("summary" in p) && skill !== "open") continue
		const i = context.portfolio.projects.findIndex(row => row.id === id)
		const selected = context.portfolio.selected?.id === id
		const en = i < 0 ? "" : (ordinals[i] ?? "number " + (i + 1)) + " project, #" + (i + 1) + ". " + (i === context.portfolio.projects.length - 1 ? "The last one. " : "")
		const cn = i < 0 ? "" : "第" + (numerals[i] ?? (i + 1)) + "个、第" + (i + 1) + "项。" + (i === context.portfolio.projects.length - 1 ? "最后一个。" : "")
		const what = skill === "open" ? ["Open the source for ", "打开"] : skill === "email" ? ["Write the author an email about ", "给作者写邮件聊聊"] : ["Tell me about ", "想了解"]
		const name = [p.label, id === p.label.toLowerCase() ? "" : id].filter(Boolean).join(" / ")
		const topic = "summary" in p && skill === "project" ? p : null
		targets[id] = [
			what[0] + (selected ? "this project we just discussed, " : "") + en + name + ". " + (topic?.summary ?? ""),
			what[1] + (selected ? "这个项目，刚才说的那个、它。" : "") + cn + name + "。" + (topic?.summaryZh ?? ""),
		]
	}
	if (skill === "email") targets.general = ["A personal email without any project reference or topic.", "没有项目主题，与作品无关的普通私人邮件。"]
	targets.unknown = ["It is not clear which project is intended, or the number does not exist in the list.", "不清楚指的是哪个项目，或者编号超出了列表范围。"]
	const id = referenced ?? await choose("Resolve project reference", targets)
	if (!id || id === "unknown") return clarify
	if (context.visitorChoice?.label === "Resolve project reference") pickedTarget = context.visitorChoice.option === targets[id]?.[language]

	const call: Operation = { kind: "read", request: skill === "email" ? { command: "email", ...(id !== "general" && { project: id }) } : { command: skill, target: id } }
	const target = PORTFOLIO_TARGETS[id as keyof typeof PORTFOLIO_TARGETS]?.label ?? title(id)
	return skill === "project" || pickedTarget ? call : confirm(call, title(skill) + " · " + target)
}
