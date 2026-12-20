import { IDENTITY, PORTFOLIO_TARGETS, PROFILE, type SocialLink } from "../config/identity"
import controlRoomSkill from "../agent/skills/control-room/SKILL.md?raw"

export interface VfsEntry {
	readonly path: string
	readonly content: string
	readonly kind: "json" | "skill" | "js"
}

export interface IframeExecResult {
	ok: boolean
	stdout: string
	result: string
	ms: number
	origin: string
	parentBlocked: boolean
}

export interface WorkerExecResult {
	ok: boolean
	sha256: string
	ms: number
	iterations: number
	stdout: string
}

const VFS_ENTRIES: readonly VfsEntry[] = [
	{ path: "/workspace/skills/control-room/SKILL.md", kind: "skill", content: controlRoomSkill },
	{
		path: "/workspace/portfolio.json",
		kind: "json",
		content: JSON.stringify({ targets: PORTFOLIO_TARGETS, email: IDENTITY.email }, null, 2),
	},
	{
		path: "/workspace/profile.json",
		kind: "json",
		content: JSON.stringify(
			{
				...PROFILE,
				site: IDENTITY.siteUrl,
				links: [PORTFOLIO_TARGETS.github.href, PORTFOLIO_TARGETS.linkedin.href, PORTFOLIO_TARGETS.blog.href],
			},
			null,
			2,
		),
	},
	{
		path: "/workspace/skills/profile-inspect/SKILL.md",
		kind: "skill",
		content: [
			"# profile-inspect",
			"Read /workspace/profile.json inside opaque iframe.",
			"Emit verified career arc (Avionics → Full-Stack → AI Agent Lead).",
			"Zero fabricated metrics; exact names AIRILoci / AIRILab / OpenClaw.",
		].join("\n"),
	},
	{
		path: "/workspace/skills/sandbox-audit/SKILL.md",
		kind: "skill",
		content: [
			"# sandbox-audit",
			"Verify opaque iframe origin === 'null'.",
			"Confirm parent DOM access throws SecurityError.",
			"Hash workspace snapshot in an ephemeral Web Worker.",
		].join("\n"),
	},
	{
		path: "/workspace/skills/js-probe/SKILL.md",
		kind: "skill",
		content: [
			"# js-probe",
			"Evaluate numeric arithmetic using sandbox.calculate. Accept numbers, parentheses and arithmetic operators.",
			"Return the expression and the result from the isolated iframe.",
		].join("\n"),
	},
	{
		path: "/workspace/src/profile-digest.js",
		kind: "js",
		content: [
			"const p = JSON.parse(VFS['/workspace/profile.json']);",
			"console.log(p.name + ' (' + p.cnName + ') · ' + p.location);",
			"console.log('now: AIRILoci / AIRILab · AI Agent & Frontend Lead');",
			"console.log('arc: Avionics → Full-Stack → AI Agent Lead');",
			"return p.focus[0];",
		].join("\n"),
	},
]

export const VFS_FILES: Readonly<Record<string, string>> = Object.fromEntries(
	VFS_ENTRIES.map((e) => [e.path, e.content]),
)

export function readVfsSkill(path: string): { path: string; bytes: number; lines: number; content: string } {
	const content = VFS_FILES[path] ?? ""
	const bytes = new TextEncoder().encode(content).byteLength
	const lines = content ? content.split("\n").length : 0
	return { path, bytes, lines, content }
}

/**
 * Executes JavaScript strictly inside a real opaque-origin
 * <iframe sandbox="allow-scripts"> with a strict Content-Security-Policy
 * (`default-src 'none'; script-src 'unsafe-inline'`, zero `unsafe-eval`).
 */
export function execInIframeSandbox(code: string, timeoutMs = 2400, input: unknown = null): Promise<IframeExecResult> {
	return new Promise((resolve) => {
		const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
		const iframe = document.createElement("iframe")
		iframe.setAttribute("sandbox", "allow-scripts")
		iframe.setAttribute("aria-hidden", "true")
		iframe.style.position = "fixed"
		iframe.style.width = "0"
		iframe.style.height = "0"
		iframe.style.border = "0"
		iframe.style.pointerEvents = "none"
		iframe.style.opacity = "0"

		const tStart = performance.now()
		let settled = false

		const cleanup = () => {
			window.removeEventListener("message", onMessage)
			window.clearTimeout(timer)
			iframe.remove()
		}

		const finish = (res: IframeExecResult) => {
			if (settled) return
			settled = true
			cleanup()
			resolve(res)
		}

		const timer = window.setTimeout(() => {
			finish({
				ok: false,
				stdout: "",
				result: `Timeout after ${timeoutMs}ms`,
				ms: Math.round((performance.now() - tStart) * 10) / 10,
				origin: "unknown",
				parentBlocked: false,
			})
		}, timeoutMs)

		const onMessage = (e: MessageEvent) => {
			if (e.source !== iframe.contentWindow || e.origin !== "null") return
			const data = e.data as {
				nonce?: string
				ok?: boolean
				stdout?: string
				result?: string
				origin?: string
				parentBlocked?: boolean
			} | null
			if (!data || data.nonce !== nonce) return
			finish({
				ok: Boolean(data.ok),
				stdout: data.stdout ?? "",
				result: data.result ?? "",
				ms: Number((performance.now() - tStart).toFixed(1)),
				origin: data.origin ?? "unknown",
				parentBlocked: Boolean(data.parentBlocked),
			})
		}

		window.addEventListener("message", onMessage)

		const safeVfsJson = JSON.stringify(VFS_FILES).replace(/</g, "\\u003c")
		const safeUserCode = code.replace(/<\/script/gi, "<\\/script")

		iframe.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline';"></head><body><script>
(function() {
  const nonce = ${JSON.stringify(nonce)};
  const VFS = Object.freeze(${safeVfsJson});
  const logs = [];
  const origConsole = { log: function() { logs.push(Array.prototype.slice.call(arguments).map(String).join(" ")); } };
  let parentBlocked = false;
  try {
    void window.parent.document.title;
    parentBlocked = false;
  } catch (err) {
    parentBlocked = true;
  }
  let ok = true;
  let result = "";
  try {
    const out = (function(VFS, console, input) {
${safeUserCode}
    })(VFS, origConsole, ${JSON.stringify(input).replace(/</g, "\\u003c")});
    if (out !== undefined) {
      result = typeof out === "string" ? out : JSON.stringify(out);
    }
  } catch (err) {
    ok = false;
    result = err && err.message ? err.message : String(err);
  }
  parent.postMessage({
    nonce: nonce,
    ok: ok,
    stdout: logs.join("\\n"),
    result: result,
    origin: String(self.origin),
    parentBlocked: parentBlocked
  }, "*");
})();
</script></body></html>`

		document.body.appendChild(iframe)
	})
}

export interface PortfolioProject {
	readonly id: string
	readonly label: string
}

export interface PortfolioContext {
	readonly projects: readonly PortfolioProject[]
	readonly selected: PortfolioProject | null
}

export type PortfolioRequest = { language?: "zh" } & (
	| { command: "profile" | "experience" | "projects" | "contact" | "scan" }
	| { command: "open"; target: string }
	| { command: "project"; target: string }
	| { command: "email"; subject?: string; body?: string; project?: string }
)

export interface PortfolioResult {
	ok: boolean
	text: string
	ms: number
	choices?: readonly string[]
	workerMs?: number
	link?: SocialLink
	projects?: readonly PortfolioProject[]
	project?: PortfolioProject
}

// Keep this pure: the iframe runs this same formatter against its own VFS data.
function draftHref(email: string, project: SocialLink | undefined, subject?: string, body?: string, language?: "zh"): string {
	if (project) {
		if (language === "zh") {
			subject = "聊聊 " + project.label + " 项目"
			body = "思引你好，\n\n我在你的作品集中看到了 " + project.label + "：\n" + project.href +
				"\n\n你最近方便聊聊这个项目吗？\n\n谢谢！"
		} else {
			subject = "Collaborating on " + project.label
			body = "Hi Siyn,\n\nI found " + project.label + " in your portfolio:\n" + project.href +
				"\n\nAre there any features or issues where a contribution would be useful? I’d be happy to discuss an approach.\n\nThanks!"
		}
	}
	const fields = new URLSearchParams()
	if (subject) fields.set("subject", subject.replace(/[\r\n]+/g, " "))
	if (body) fields.set("body", body.replace(/\r\n|\r|\n/g, "\r\n"))
	const encoded = fields.toString().replace(/\+/g, "%20")
	return "mailto:" + email + (encoded ? "?" + encoded : "")
}

function catalogTarget(key?: string) {
	const id = key?.trim().toLowerCase()
	return id && Object.hasOwn(PORTFOLIO_TARGETS, id) ? PORTFOLIO_TARGETS[id as keyof typeof PORTFOLIO_TARGETS] : undefined
}

function matchesCatalog(project: PortfolioProject | null): boolean {
	if (!project || typeof project.id !== "string") return false
	const entry = catalogTarget(project.id)
	return !!entry && "summary" in entry && project.label === entry.label
}

export function isPortfolioActionAllowed(request: PortfolioRequest, href: string): boolean {
	const target = catalogTarget(request.command === "open" ? request.target : request.command === "email" ? request.project : undefined)
	if (request.command === "open") return target !== undefined && target.href === href
	if (request.command !== "email") return false
	if (request.project !== undefined && (!target || !("summary" in target) || request.subject !== undefined || request.body !== undefined)) return false
	return href === draftHref(IDENTITY.email, target, request.subject, request.body, request.language)
}

// All visitor-supplied text is passed as JSON data to this fixed iframe program.
const portfolioProgram = `
const p = JSON.parse(VFS["/workspace/profile.json"]);
const {targets, email} = JSON.parse(VFS["/workspace/portfolio.json"]);
const zh = input.language === "zh";
switch (input.command) {
  case "profile":
    return {text: [p.name + " · " + p.cnName, p.role, p.location, ...p.focus].join("\\n")};
  case "experience":
    return {text: [...p.arc, p.education].join("\\n")};
  case "projects": {
    const projects = Object.entries(targets).filter(([, t]) => t.summary).map(([id, t]) => ({id, label: t.label}));
    const list = projects.map(({id, label}, i) => (i + 1) + ". " + label + (zh ? "" : " (" + id + ")") +
      "\\n" + (zh ? targets[id].summaryZh || targets[id].summary : targets[id].summary)).join("\\n\\n");
    return {text: list, projects};
  }
  case "contact":
    return {text: [email, "GitHub · " + targets.github.href, "LinkedIn · " + targets.linkedin.href].join("\\n")};
  case "project":
  case "open": {
    if (!Object.hasOwn(targets, input.target)) throw new Error((zh ? "找不到这个目标。可打开：" : "Unknown destination. Available: ") + Object.keys(targets).join(", "));
    const {label, href, summary, summaryZh} = targets[input.target];
    const project = summary ? {id: input.target, label} : undefined;
    if (input.command === "project") {
      if (!project) throw new Error(zh ? "这个名称没有对应的项目。" : "No project with that name.");
      return {text: label + "\\n" + (zh ? summaryZh || summary : summary), project};
    }
    const text = zh && project ? "已选中 " + label + "。\\n项目仓库：" + href : label + " · " + href;
    return {text, link: {label, href}, project};
  }
  case "email": {
    const draft = ${draftHref.toString()};
    let project;
    if (input.project !== undefined) {
      if (input.subject !== undefined || input.body !== undefined) throw new Error(zh ? "请选择一个项目，或输入自己的主题和正文。" : "Use a project ID or custom draft text.");
      if (!Object.hasOwn(targets, input.project) || !targets[input.project].summary) throw new Error(zh ? "找不到这个项目。可以先说「看看你做过的项目」。" : "Unknown project. Run projects to see the portfolio.");
      project = targets[input.project];
    }
    const href = draft(email, project, input.subject, input.body, input.language);
    const mail = new URL(href);
    const subject = mail.searchParams.get("subject"), body = mail.searchParams.get("body");
    const text = zh ? ["邮件草稿", "收件人：" + mail.pathname, subject && "主题：" + subject, body && "\\n" + body].filter(Boolean).join("\\n") :
      project ? project.label + " collaboration draft" : "Email draft for " + email;
    return {text, link: {label: zh ? "打开邮件草稿" : "Open email draft", href}, project: project && {id: input.project, label: project.label}};
  }
  case "scan":
    return {snapshot: JSON.stringify(VFS), files: Object.keys(VFS).length};
  default:
    throw new Error("Unknown portfolio command.");
}`

export async function executePortfolioRequest(request: PortfolioRequest, onWorkerDispatch?: (iframeMs: number) => boolean): Promise<PortfolioResult> {
	const start = performance.now()
	const input = request.command === "email" ? { ...request, project: request.project?.trim().toLowerCase() }
		: "target" in request ? { ...request, target: request.target.trim().toLowerCase() } : request
	const res = await execInIframeSandbox(portfolioProgram, 2400, input)
	if (!res.ok) return { ok: false, text: res.result, ms: res.ms }
	if (!res.parentBlocked || res.origin !== "null") return { ok: false, text: "Sandbox isolation check failed.", ms: res.ms }
	const reply = JSON.parse(res.result)
	if (request.command === "scan") {
		if (onWorkerDispatch && !onWorkerDispatch(res.ms)) return { ok: false, text: "Command cancelled.", ms: res.ms }
		const worker = await execInEphemeralWorker("portfolio.scan", reply.snapshot)
		const ms = performance.now() - start
		if (!worker.ok) return { ok: false, text: worker.stdout, ms, workerMs: worker.ms }
		const bytes = new TextEncoder().encode(reply.snapshot).byteLength
		return { ok: true, ms, workerMs: worker.ms, text: [
			"Opaque iframe · origin " + res.origin + " · parent DOM blocked · " + res.ms + " ms",
			"Worker · " + reply.files + " public VFS files · " + bytes + " bytes · " + worker.ms + " ms",
			"SHA-256 " + worker.sha256,
		].join("\n") }
	}
	const action = request.command === "open" || request.command === "email"
	const id = "target" in request ? request.target : request.command === "email" ? request.project : undefined
	if (typeof reply.text !== "string" || (action && (!reply.link || !isPortfolioActionAllowed(request, reply.link.href)))
		|| (request.command === "project" && !reply.project)
		|| (reply.project && (!matchesCatalog(reply.project) || reply.project.id !== id?.trim().toLowerCase()))
		|| (request.command === "projects" && (!Array.isArray(reply.projects) || !reply.projects.every(matchesCatalog)))) {
		return { ok: false, text: "Unexpected sandbox response.", ms: res.ms }
	}
	return { ok: true, ms: res.ms, text: reply.text, projects: request.command === "projects" ? reply.projects : undefined,
		link: action ? reply.link : undefined, project: id ? reply.project : undefined }
}

export interface SandboxProbeResult {
	ok: boolean
	detail: string
	iframeMs: number
	workerMs: number
	sha256: string
}

/**
 * Runs a real end-to-end isolation self-test across BOTH
 * the opaque-origin <iframe> sandbox and an ephemeral Web Worker.
 */
export async function probeBrowserSandbox(onWorker?: () => void): Promise<SandboxProbeResult> {
	const iframeRes = await execInIframeSandbox(
		"const p = JSON.parse(VFS['/workspace/profile.json']); console.log('probe-ok'); return p.name + ':' + self.origin;",
	)
	onWorker?.()
	const workerRes = await execInEphemeralWorker("sandbox-probe", `probe:${iframeRes.origin}:${iframeRes.result}`)
	const ok = iframeRes.ok && iframeRes.origin === "null" && iframeRes.parentBlocked && workerRes.ok
	const detail = ok
		? `Verified · iframe ${iframeRes.ms.toFixed(0)}ms · worker ${workerRes.ms.toFixed(0)}ms · sha256 ${workerRes.sha256.slice(0, 8)}…`
		: `Failed · origin=${iframeRes.origin} · parentBlocked=${String(iframeRes.parentBlocked)} · worker=${String(workerRes.ok)}`
	return {
		ok,
		detail,
		iframeMs: iframeRes.ms,
		workerMs: workerRes.ms,
		sha256: workerRes.sha256,
	}
}

/**
 * Spawns a real ephemeral Web Worker via Blob URL,
 * hashes inputData using WebCrypto SHA-256 + lightweight CPU checksum,
 * and immediately terminates the worker and revokes its URL.
 */
export function execInEphemeralWorker(taskName: string, inputData: string, timeoutMs = 2400): Promise<WorkerExecResult> {
	return new Promise((resolve) => {
		const tStart = performance.now()
		const workerSource = `
self.onmessage = async (e) => {
  const { taskName, inputData } = e.data;
  const enc = new TextEncoder().encode(inputData);
  const digestBuf = await crypto.subtle.digest("SHA-256", enc);
  const hashArr = Array.from(new Uint8Array(digestBuf));
  const sha256 = hashArr.map((b) => b.toString(16).padStart(2, "0")).join("");
  let acc = 0;
  const iterations = 65536;
  for (let i = 0; i < iterations; i++) {
    acc = (acc + ((i * 2654435761) >>> 0)) >>> 0;
  }
  self.postMessage({
    ok: true,
    sha256,
    iterations,
    checksum: acc.toString(16).padStart(8, "0"),
    taskName,
    bytes: enc.byteLength,
  });
};
`
		let blobUrl = ""
		let worker: Worker | null = null
		let settled = false

		const cleanup = () => {
			window.clearTimeout(timer)
			if (worker) {
				worker.terminate()
				worker = null
			}
			if (blobUrl) {
				URL.revokeObjectURL(blobUrl)
				blobUrl = ""
			}
		}

		const finish = (res: WorkerExecResult) => {
			if (settled) return
			settled = true
			cleanup()
			resolve(res)
		}

		const timer = window.setTimeout(() => {
			finish({
				ok: false,
				sha256: "timeout",
				ms: Number((performance.now() - tStart).toFixed(1)),
				iterations: 0,
				stdout: `Worker timed out after ${timeoutMs}ms`,
			})
		}, timeoutMs)

		try {
			const blob = new Blob([workerSource], { type: "text/javascript" })
			blobUrl = URL.createObjectURL(blob)
			worker = new Worker(blobUrl)
			worker.onmessage = (ev) => {
				const d = ev.data as {
					ok: boolean
					sha256: string
					iterations: number
					checksum: string
					taskName: string
					bytes: number
				}
				const ms = Number((performance.now() - tStart).toFixed(1))
				finish({
					ok: d.ok,
					sha256: d.sha256,
					ms,
					iterations: d.iterations,
					stdout: `task=${d.taskName} · ${d.bytes}B · sha256=${d.sha256.slice(0, 16)}… · crc=${d.checksum} · terminated`,
				})
			}
			worker.onerror = (err) => {
				finish({
					ok: false,
					sha256: "error",
					ms: Number((performance.now() - tStart).toFixed(1)),
					iterations: 0,
					stdout: err.message || "Worker execution error",
				})
			}
			worker.postMessage({ taskName, inputData })
		} catch (err) {
			finish({
				ok: false,
				sha256: "unavailable",
				ms: Number((performance.now() - tStart).toFixed(1)),
				iterations: 0,
				stdout: err instanceof Error ? err.message : String(err),
			})
		}
	})
}
