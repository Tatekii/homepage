import { MODEL_DTYPE, MODEL_LOADING_MESSAGE } from "../config/localModel"
import type { SceneLocation } from "../engine/CommandStage"

const firstQuestion = "Try “show me your projects”"
type Signal = "boot" | "ready" | "running" | "error"
type LineKind = "reply" | "tool" | "notice" | "error" | "question"
export interface TerminalScreen {
	readonly entries: readonly { kind: LineKind | "command" | "choice" | "link"; text: string }[]
	readonly draft: string
	readonly status: string
	readonly signal: Signal
	readonly startup: string | null
	readonly percent: number | null
}

/** A single command line shared by scene controls and the agent. */
export class CommandTerminal {
	private readonly output: HTMLElement
	private readonly input: HTMLInputElement
	private readonly prompt: HTMLButtonElement
	private readonly scenes: HTMLFieldSetElement
	private readonly submit: HTMLButtonElement
	private readonly stop: HTMLButtonElement
	private readonly unqueue: HTMLButtonElement
	private readonly elapsed: HTMLElement
	private timer?: number
	private readonly bootMessage: HTMLElement
	private readonly retry: HTMLButtonElement
	private readonly status: HTMLElement
	private readonly meter: HTMLElement
	private readonly listeners = new AbortController()
	private readonly history: string[] = []
	private choices: { group: HTMLFieldSetElement; select: (index: number) => void } | null = null
	private cursor = 0
	private draft = ""
	private composing = false
	private imeKey = false
	private dismissed = false
	private suggestion = firstQuestion
	private signal: Signal = "boot"
	private signalLabel = MODEL_DTYPE + " weights"
	private entries: TerminalScreen["entries"] = []
	private screen?: TerminalScreen

	constructor(private readonly root: HTMLElement, execute: (rawLine: string) => void, retryStartup: () => void) {
		root.innerHTML = `
			<div class="command-shell">
				<div class="command-head">
					<button class="command-prompt" type="button" aria-label="Show conversation history" title="Show conversation history" aria-controls="command-output" aria-expanded="false" disabled>
						<span class="command-mark" aria-hidden="true"></span><span class="command-title" aria-hidden="true">MAGI</span><span class="history-tab" aria-hidden="true"></span>
					</button>
					<fieldset class="scene-selector" aria-label="Switch scene" hidden disabled>
						<button type="button" value="nerv" title="Tactical command room" aria-pressed="false">NERV</button>
						<button type="button" value="wunder" title="AAA Wunder battle bridge" aria-pressed="false">Wunder</button>
						<button type="button" value="control" title="Oldest House · Communications Department" aria-pressed="false">Control</button>
						<button type="button" value="resonant" title="Control Resonant · Manhattan" aria-pressed="false">Resonant</button>
					</fieldset>
					<span class="command-rule" aria-hidden="true"></span>
					<span class="command-state"><span class="command-reading" role="status">${this.signalLabel}</span></span><span class="command-meter" role="progressbar" aria-label="Current operation progress" aria-valuemin="0" aria-valuemax="100" hidden></span>
					<span class="command-elapsed" aria-hidden="true" hidden></span>
				</div>
				<div id="command-output" class="command-output" role="log" aria-label="Conversation history" aria-live="polite" aria-relevant="additions" tabindex="0" hidden inert></div>
				<form class="command-line" aria-label="Command line" autocomplete="off">
					<span class="input-glyph" aria-hidden="true"></span>
					<span class="boot-message" role="status">${MODEL_LOADING_MESSAGE}</span>
					<input class="command-input" type="text" aria-label="Ask a question or enter a command" aria-describedby="command-hint" placeholder="${firstQuestion}" spellcheck="false" autocapitalize="off" autocorrect="off" enterkeyhint="go" disabled hidden>
					<button class="command-stop" type="button" aria-label="Stop current request" title="Stop current request" hidden>Stop</button>
					<button class="command-unqueue" type="button" aria-label="Remove next request from queue" title="Remove next request from queue" hidden>Queued ×</button>
					<button class="command-submit" type="submit" aria-label="Send" title="Send" disabled>
						<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M18 5v6a2 2 0 0 1-2 2H6m4-4-4 4 4 4"/></svg>
					</button>
					<button class="command-retry" type="button" hidden>Retry</button>
				</form>
				<span class="sr-only" id="command-hint">Press Enter to send, Up or Down to recall an input, and Escape to hide the conversation.</span>
			</div>`
		this.output = root.querySelector<HTMLElement>(".command-output")!
		this.input = root.querySelector<HTMLInputElement>(".command-input")!
		this.prompt = root.querySelector<HTMLButtonElement>(".command-prompt")!
		this.submit = root.querySelector<HTMLButtonElement>(".command-submit")!
		this.stop = root.querySelector<HTMLButtonElement>(".command-stop")!
		this.unqueue = root.querySelector<HTMLButtonElement>(".command-unqueue")!
		this.elapsed = root.querySelector<HTMLElement>(".command-elapsed")!
		this.bootMessage = root.querySelector<HTMLElement>(".boot-message")!
		this.retry = root.querySelector<HTMLButtonElement>(".command-retry")!
		this.status = root.querySelector<HTMLElement>(".command-reading")!
		this.meter = root.querySelector<HTMLElement>(".command-meter")!
		const options = { signal: this.listeners.signal }
		this.scenes = root.querySelector<HTMLFieldSetElement>(".scene-selector")!
		this.scenes.addEventListener("click", event => {
			const button = event.target
			if (!(button instanceof HTMLButtonElement) || button.getAttribute("aria-pressed") === "true") return
			if (this.output.hidden) this.dismissed = true
			execute("/scene " + button.value)
		}, options)
		this.retry.addEventListener("click", retryStartup, options)
		this.stop.addEventListener("click", () => {
			execute("/stop")
			this.focus()
		}, options)
		this.unqueue.addEventListener("click", () => {
			this.syncSubmit()
			this.focus()
		}, options)
		this.output.addEventListener("click", event => {
			if (this.input.disabled) return
			const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>(".command-choice") : null
			if (!button || !this.choices?.group.contains(button)) return
			const draft = this.input.value
			this.input.value = button.value
			this.input.form!.requestSubmit()
			this.input.value = draft
			this.syncSubmit()
			if (event.detail === 0) this.focus()
		}, options)
		this.prompt.addEventListener("click", () => {
			if (this.output.hidden) this.showOutput()
			else this.hideOutput()
		}, options)
		this.input.addEventListener("compositionstart", () => { this.composing = true }, options)
		this.input.addEventListener("compositionend", () => { this.composing = false }, options)
		this.input.addEventListener("keyup", () => { this.imeKey = false }, options)
		this.input.addEventListener("input", () => {
			this.cursor = this.history.length
			this.syncSubmit()
		}, options)
		root.addEventListener("keydown", event => {
			// A candidate-confirming Enter may arrive after compositionend on WebKit.
			this.imeKey = event.isComposing || this.composing || event.keyCode === 229
			if (this.imeKey || event.metaKey || event.ctrlKey || event.altKey) return
			if (event.key === "Escape") {
				event.preventDefault()
				event.stopPropagation()
				this.collapse()
				return
			}
			if (event.target !== this.input || event.shiftKey || !this.history.length) return
			if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
			event.preventDefault()
			if (this.cursor === this.history.length) this.draft = this.input.value
			const step = event.key === "ArrowUp" ? -1 : 1
			this.cursor = Math.min(this.history.length, Math.max(0, this.cursor + step))
			this.input.value = this.history[this.cursor] ?? this.draft
			this.syncSubmit()
			this.input.setSelectionRange(this.input.value.length, this.input.value.length)
		}, options)
		root.querySelector("form")!.addEventListener("submit", event => {
			event.preventDefault()
			if (this.input.disabled) return
			const line = this.input.value.trim()
			if (!line || this.composing || this.imeKey) return
			// A pending request stays in the editable input until it can actually run.
			if (this.timer !== undefined && !["/stop", "/cancel", "cancel", "/status", "/trace", "/help", "?"].includes(line.toLowerCase())) {
				this.unqueue.hidden = false
				this.submit.hidden = true
				this.showOutput()
				return
			}
			const choices = this.choices
			this.dismissChoices()
			if (this.history.at(-1) !== line) this.history.push(line)
			this.cursor = this.history.length
			this.input.value = this.draft = ""
			this.syncSubmit()
			this.showOutput()
			const echo = document.createElement("div")
			echo.className = "command-echo"
			echo.textContent = `❯ ${line}`
			this.append(echo, "command", line)
			const index = choices ? [...choices.group.querySelectorAll("button")].findIndex(button => button.value === line) : -1
			if (choices && index >= 0) choices.select(index)
			else execute(line)
		}, options)
	}

	beginTurn(): void {
		this.scenes.disabled = true
		const started = performance.now()
		const tick = () => { this.elapsed.textContent = ((performance.now() - started) / 1000).toFixed(1) + " s" }
		tick()
		this.timer = window.setInterval(tick, 200)
		this.stop.hidden = this.elapsed.hidden = false
		this.input.placeholder = "Type your next request…"
		this.submit.title = "Send next"
		this.submit.setAttribute("aria-label", this.submit.title)
		this.setSignal("running", "Reading request")
	}

	endTurn(continueWithDraft = false): void {
		this.scenes.disabled = this.input.disabled
		window.clearInterval(this.timer)
		this.timer = undefined
		this.stop.hidden = this.elapsed.hidden = true
		this.submit.title = "Send"
		this.submit.setAttribute("aria-label", this.submit.title)
		if (!this.choices) this.input.placeholder = this.suggestion
		const queued = !this.unqueue.hidden
		this.syncSubmit()
		if (queued && continueWithDraft && !this.input.disabled) this.input.form!.requestSubmit()
	}

	private showOutput(): void {
		this.dismissed = false
		this.output.hidden = false
		this.prompt.setAttribute("aria-expanded", "true")
		this.prompt.setAttribute("aria-label", "Hide conversation history")
		this.prompt.title = "Hide conversation history"
		this.output.scrollTop = this.output.scrollHeight
	}

	private append(node: HTMLElement, kind: TerminalScreen["entries"][number]["kind"], text = node.textContent ?? "", readFromStart = false): void {
		// The physical terminal has a short scrollback. The HUD keeps the full conversation.
		this.entries = [...this.entries.slice(-23), { kind, text: text.slice(0, 6000) }]
		this.screen = undefined
		const atBottom = this.output.scrollHeight - this.output.scrollTop - this.output.clientHeight < 4
		if (/\p{Script=Han}/u.test(node.textContent ?? "")) node.lang = "zh-CN"
		this.output.append(node)
		this.prompt.disabled = this.input.disabled
		if (this.output.hidden && !this.dismissed) this.showOutput()
		else if (atBottom) {
			if (readFromStart && node.clientHeight > this.output.clientHeight) {
				this.output.scrollTop += node.getBoundingClientRect().top - this.output.getBoundingClientRect().top - 12
			} else this.output.scrollTop = this.output.scrollHeight
		}
	}

	write(text: string, kind: LineKind = "reply"): void {
		const line = document.createElement("div")
		line.className = "command-" + kind
		line.textContent = text
		this.append(line, kind)
	}

	writeProjects(text: string, projects: readonly { id: string; label: string }[]): void {
		const headings = projects.map((p, i) => `${i + 1}. ${p.label}`)
		const list = document.createElement("div")
		list.className = "command-projects"
		for (const [i, row] of text.split("\n").entries()) {
			if (i) list.append("\n")
			const index = headings.findIndex((heading, i) => row === heading || row === heading + " (" + projects[i].id + ")")
			if (index === -1) list.append(row)
			else {
				const title = document.createElement("strong")
				const number = document.createElement("span")
				number.textContent = String(index + 1) + ". "
				title.append(number, projects[index].label)
				if (row !== headings[index]) {
					const id = document.createElement("small")
					id.textContent = row.slice(headings[index].length)
					title.append(id)
				}
				list.append(title)
			}
		}
		this.append(list, "reply", text, true)
	}

	choose(labels: readonly string[], select: (index: number) => void): void {
		this.dismissChoices()
		if (!labels.length) return
		const group = document.createElement("fieldset")
		group.className = "command-choices"
		const chinese = labels.some(label => /\p{Script=Han}/u.test(label))
		group.setAttribute("aria-label", chinese ? "选择一个选项" : "Choose an option")
		let list: HTMLElement = group
		for (const [index, label] of labels.entries()) {
			if (labels.length > 5 && index === 3) {
				const more = document.createElement("details")
				const summary = document.createElement("summary")
				summary.textContent = chinese ? "更多选项" : "More options"
				list = document.createElement("div")
				list.className = "command-more-choices"
				more.append(summary, list)
				group.append(more)
			}
			const button = document.createElement("button")
			button.type = "button"
			button.className = "command-choice"
			button.value = String(index + 1)
			const number = document.createElement("span")
			number.className = "choice-number"
			number.textContent = String(index + 1)
			button.append(number, " " + label)
			list.append(button)
		}
		this.choices = { group, select }
		this.input.placeholder = chinese ? "选一项，或直接回复…" : "Choose an option or type a reply…"
		this.updateStatus()
		const visible = labels.length > 5 ? labels.slice(0, 3) : labels
		this.append(group, "choice", visible.map((label, i) => `${i + 1}. ${label}`).join("    "))
	}

	dismissChoices(): void {
		if (this.choices) this.choices.group.disabled = true
		this.choices = null
		this.input.placeholder = this.suggestion
		this.updateStatus()
	}

	link(label: string, url: string, action?: () => void): void {
		let href: URL
		try {
			href = new URL(url, document.baseURI)
		} catch {
			this.write(label)
			return
		}
		if (!["https:", "http:", "mailto:"].includes(href.protocol)) {
			this.write(label)
			return
		}
		const anchor = document.createElement("a")
		anchor.href = href.href
		anchor.textContent = label
		if (href.protocol !== "mailto:" && href.origin !== location.origin) {
			anchor.target = "_blank"
			anchor.rel = "noopener noreferrer"
		}
		if (action) anchor.addEventListener("click", event => {
			if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
			event.preventDefault()
			action()
		})
		const line = document.createElement("div")
		line.className = "command-link"
		line.append(anchor)
		this.append(line, "link", label + "  ↗")
	}

	clear(): void {
		this.entries = []
		this.screen = undefined
		this.dismissChoices()
		this.output.replaceChildren()
		this.hideOutput()
		this.prompt.disabled = true
	}

	private hideOutput(): void {
		this.dismissed = true
		this.output.hidden = true
		this.prompt.setAttribute("aria-expanded", "false")
		this.prompt.setAttribute("aria-label", "Show conversation history")
		this.prompt.title = "Show conversation history"
	}

	collapse(): void {
		this.hideOutput()
		if (document.activeElement instanceof HTMLElement && this.root.contains(document.activeElement)) {
			document.activeElement.blur()
		}
	}

	suggest(example = firstQuestion): void {
		this.suggestion = example
		if (!this.choices) this.input.placeholder = example
	}

	setSignal(signal: Signal, label: string): void {
		if (this.signal !== signal) this.screen = undefined
		this.signal = signal
		this.signalLabel = label
		if (this.root.dataset.signal !== signal) this.root.dataset.signal = signal
		this.updateStatus()
	}

	private updateStatus(): void {
		const waiting = this.signal === "ready" && this.choices !== null
		const text = waiting ? "Select an option" : this.signalLabel
		this.root.toggleAttribute("data-awaiting", waiting)
		if (this.status.textContent !== text) {
			this.status.textContent = text
			this.status.title = text
			this.screen = undefined
		}
	}

	setMeter(fraction: number | null): void {
		if (this.meter.hidden !== (fraction === null)) this.screen = undefined
		this.meter.hidden = fraction === null
		if (fraction === null) return
		const percentage = String(Math.round(fraction * 100))
		if (this.meter.getAttribute("aria-valuenow") !== percentage) {
			this.screen = undefined
			this.meter.setAttribute("aria-valuenow", percentage)
			this.meter.style.setProperty("--meter-fill", percentage + "%")
		}
	}

	setScene(location: SceneLocation | null) {
		if (this.root.dataset.scene === (location ?? "2d")) return
		this.root.dataset.scene = location ?? "2d"
		this.prompt.querySelector(".command-title")!.textContent = location === "control" || location === "resonant" ? "FBC" : "MAGI"
		this.scenes.hidden = !location
		for (const button of this.scenes.querySelectorAll("button")) {
			button.setAttribute("aria-pressed", String(button.value === location))
		}
	}

	setStartup(message: string | null, canRetry = false): void {
		const locked = message !== null
		if (this.input.disabled !== locked) {
			this.screen = undefined
			this.input.disabled = locked
			this.scenes.disabled = locked || this.timer !== undefined
			this.input.hidden = locked
			this.output.inert = locked
			this.prompt.disabled = locked || !this.output.childElementCount
			this.bootMessage.hidden = !locked
			this.syncSubmit()
		}
		if (locked && this.bootMessage.textContent !== message) {
			this.bootMessage.textContent = message
			this.screen = undefined
		}
		this.retry.hidden = !canRetry
		this.submit.hidden = canRetry || !this.unqueue.hidden
	}

	private syncSubmit(): void {
		this.unqueue.hidden = true
		this.submit.hidden = !this.retry.hidden
		this.submit.disabled = this.input.disabled || !this.input.value.trim()
		this.screen = undefined
	}

	/** The same output and input line on the wall, including commands with no agent turn. */
	getScreen(): TerminalScreen {
		return this.screen ??= {
			entries: this.entries, draft: this.input.value, signal: this.signal,
			status: this.status.textContent ?? this.signalLabel,
			startup: this.input.disabled ? this.bootMessage.textContent : null,
			percent: this.meter.hidden ? null : Number(this.meter.getAttribute("aria-valuenow")),
		}
	}

	focus(command = false): boolean {
		if (this.input.disabled) return false
		if (command && !this.input.value) this.input.value = "/"
		this.syncSubmit()
		this.input.focus({ preventScroll: true })
		return true
	}

	dispose(): void {
		window.clearInterval(this.timer)
		this.dismissChoices()
		this.listeners.abort()
		this.root.replaceChildren()
	}
}
