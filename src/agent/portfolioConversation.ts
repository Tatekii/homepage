import { PORTFOLIO_TARGETS } from "../config/identity"
import type { PortfolioContext, PortfolioRequest } from "../sandbox/BrowserSandbox"

type Action = "open" | "email"
type Turn = { request: PortfolioRequest } | { reply: string; pending?: Action } | null

const publicProjects = Object.entries(PORTFOLIO_TARGETS)
	.filter(([, target]) => "summary" in target)
	.map(([id, target]) => ({ id, label: target.label }))

const digits = "零一二三四五六七八九"
const ordinals = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]

function ordinal(text: string, count: number): number | undefined {
	const fromEnd = /^(?:倒数|最后|last$)/.test(text)
	if (/^(?:最后(?:一)?(?:个|项)?|last)$/.test(text)) return count - 1
	const value = text.replace(/ /g, "").replace(/^(?:倒数)?第|^倒数|^(?:number|no\.|#)/, "").replace(/(?:个|项|号|st|nd|rd|th)$/, "")
	let n: number
	if (/^\d+$/.test(value)) n = Number(value)
	else if (/^[一二两三四五六七八九十]{1,3}$/.test(value)) {
		const [tens, ones] = value.replace("两", "二").split("十")
		n = ones === undefined ? digits.indexOf(tens) : (tens ? digits.indexOf(tens) : 1) * 10 + (ones ? digits.indexOf(ones) : 0)
	} else {
		const index = ordinals.indexOf(text)
		if (index < 0) return
		n = index + 1
	}
	return fromEnd ? count - n : n - 1
}

function normalizeName(name: string) {
	return name.toLowerCase().replace(/[\s_-]/g, "")
}

// null is a recognized but unresolved reference; undefined is ordinary prose.
function resolveReference(text: string, context: PortfolioContext): string | null | undefined {
	const phrase = text.trim().replace(/^(?:(?:就是|就|选|是|the\s+|project\s+))+/, "")
	const name = phrase.replace(/(?:那个)?(?:项目|作品)$|\s+(?:one|project)$/, "").trim()
	if (/^(?:这|那)(?:一?个|项)?(?:项目|作品)?$|^(?:它|刚才的|上一个(?:项目)?|it|(?:this|that)(?: (?:one|project))?|(?:selected|same|previous) (?:one|project))$/.test(phrase)) return context.selected?.id ?? null
	const index = ordinal(name, context.projects.length)
	if (index !== undefined) return context.projects[index]?.id ?? null
	const catalog = [...context.projects, ...(context.selected ? [context.selected] : []), ...publicProjects]
	const key = normalizeName(name)
	return catalog.find(p => normalizeName(p.id) === key || normalizeName(p.label) === key)?.id
}

const projectList = /(?:哪些|什么|几个|所有|全部|列出|展示|看看|看下|看一下|了解|介绍|做过|做了|参与过|做的).{0,16}(?:项目|作品)|(?:项目|作品)(?:列表|清单|都?有哪些|有什么)|\b(?:(?:your|the|any|some|all|which|what) (?:open.source )?(?:projects|portfolio)|your work|project list|list of projects|what (?:you(?:'ve| have) (?:built|made|worked on)|(?:have you|did you) (?:build|make|work on|built)))\b/
const contactInfo = /联系方式|怎么(?:才能)?联系|如何联系|联系.{0,4}方式|(?:邮箱|电子邮件)(?:地址|是|多少)|(?:你的|您的|你有|您有)邮箱|\be-?mail address\b|\b(?:contact (?:details|info(?:rmation)?)|(?:your|his) (?:e-?mail(?: address)?|contact details)|do you have an? e-?mail|(?:how|where) (?:can|could|do) i (?:reach|contact|e-?mail|get in touch))\b/
const experience = /工作(?:经历|经验|履历)|从业经历|职业(?:经历|生涯|背景)|教育(?:背景|经历)|在哪.{0,8}(?:工作|上过班)|\b(?:work (?:history|experience)|career|education|employment history|professional background|where (?:have you|did you) work)\b/
const profile = /自我介绍|介绍.{0,5}(?:你自己|一下自己|下自己)|你是(?:谁|做什么的)|你.{0,3}(?:擅长什么|做什么工作)|\b(?:who (?:are you|is siyn)|tell me (?:a (?:bit|little) )?about yourself|introduce yourself|what do you do)\b/
const projectWords = /项目|作品|\b(?:projects?|portfolio|repos?)\b/
export function planPortfolioTurn(text: string, context: PortfolioContext, pending?: Action | null): Turn {
	const raw = text.normalize("NFKC").replace(/[’‘]/g, "'").trim().toLowerCase().replace(/[。.!！?？]+$/, "").trim()
	if (!raw || /(?:不要|请勿|不用|不想|不需要|不打算|别再|别帮|别给|别打开|别发|别写|先不)|\b(?:not|never|without|don't|dont|shouldn't|wouldn't|won't|stop|cancel|avoid)\b/.test(raw)) return null

	const zh = /[\u3400-\u9fff]/.test(raw)
	const locale = zh ? { language: "zh" as const } : {}
	const ask = (action: Action): Turn => {
		const choices = context.projects.map((p, i) => `${i + 1}. ${p.label}`).join(" / ")
		const question = zh
			? action === "open" ? "你想打开哪个项目？" : "你想在邮件里聊哪个项目？"
			: action === "open" ? "Which project should I open?" : "Which project would you like to email me about?"
		return { pending: action, reply: question + " " + (choices || (zh ? "可以直接告诉我名字，也可以先问我有哪些项目。" : "Give me its name, or ask me which projects I’ve worked on.")) }
	}
	const command = raw.replace(/^(?:(?:麻烦|请问|请|可以|能不能|能否|能|帮我|帮忙|我想要?|我要|我希望|你)(?:\s*)|(?:please|(?:can|could|would) you|(?:can|could|may) i|i(?:'d like| would like| want)(?: to)?|help me|let me)\s+)+/, "")
		.replace(/(?:好吗|好么|可以吗|行吗|吗|吧|一下子)$/, "").trim()
	const email = /^(?:(?:给(?:你|您|作者|siyn)|跟你|向你)?(?:发|写|起草|草拟)(?:一?[封个])?(?:合作|电子)?邮件|e-?mail(?: (?:you|siyn)\b|$)|(?:write|send|draft|compose) (?:you |siyn |me )?(?:an? |the )?(?:e-?mail|message)\b)/.exec(command)
	if (email) {
		// A plain draft has no project. An explicit topic must be resolved before composing.
		const rest = command.slice(email[0].length).trim()
		const topic = /(?:聊聊?|讨论|说说|谈谈|关于|针对|\b(?:about|regarding|discuss(?:ing)?|for)\s+)\s*(.+)/.exec(rest)?.[1]
		if (topic || projectWords.test(rest)) {
			const subject = (topic ?? rest).replace(/(?:的(?:合作|事情|问题)|[，,].*)$/, "").trim()
			const project = resolveReference(subject, context)
			return project ? { request: { command: "email", project, ...locale } } : ask("email")
		}
		if (rest && !/^(?:(?:给|发给)(?:你|您|作者|siyn)|(?:to )?(?:you|siyn)|please)$/.test(rest)) return null
		return { request: { command: "email", ...locale } }
	}
	if (contactInfo.test(raw)) return { request: { command: "contact", ...locale } }
	if (experience.test(raw)) return { request: { command: "experience", ...locale } }
	if (profile.test(raw)) return { request: { command: "profile", ...locale } }

	const open = /^(?:(?:打开|点开|访问|带我去|看一下|看一看|看下|看看|瞧瞧|看)(?:一下)?|(?:open|visit|take me to|pull up|check out|see|show me|take a look at|look at)\b)\s*/.exec(command)
	const info = /^(?:了解(?:一下)?|介绍(?:一下)?|告诉我|tell me (?:more )?about\s+|what is\s+)/.exec(command)
	const target = command.slice((open ?? info)?.[0].length ?? 0).replace(/^(?:你的|您的|your\s+)/, "").replace(/(?:的(?:项目)?(?:网页|仓库|页面)|\s+(?:repo|repository|page))$/, "").trim()
	const project = resolveReference(target, context)
	if (project !== undefined && (info || (!open && !pending))) {
		return { request: project ? { command: "project", target: project, ...locale } : { command: "projects", ...locale } }
	}
	if (open && /^(?:github|linkedin|blog|homepage|博客)$/.test(target)) {
		return { request: { command: "open", target: target === "博客" ? "blog" : target, ...locale } }
	}
	if (project !== undefined && !info) {
		const action = open ? "open" : pending ?? "open"
		if (!project) return ask(action)
		return { request: action === "email" ? { command: "email", project, ...locale } : { command: "open", target: project, ...locale } }
	}
	if (projectList.test(raw)) return { request: { command: "projects", ...locale } }
	if (open && /^(?:打开|点开|open\b)/.test(command)) return ask("open")
	return null
}
