const firstQuestion = "试试「带我去舰桥」或「推荐一个项目」"

/** A single command line shared by scene controls and the agent. */
export class CommandTerminal {
	private readonly output: HTMLElement
	private readonly input: HTMLInputElement
	private readonly prompt: HTMLButtonElement
	private readonly listeners = new AbortController()
	private readonly history: string[] = []
	private cursor = 0
	private draft = ""
	private composing = false
	private imeKey = false
	private dismissed = false

	constructor(private readonly root: HTMLElement, execute: (rawLine: string) => void) {
		root.innerHTML = `
			<div class="command-shell" lang="zh-CN">
				<div id="command-output" class="command-output" role="log" aria-label="对话记录" aria-live="polite" aria-relevant="additions" tabindex="0" hidden></div>
				<form class="command-line" aria-label="访客对话终端" autocomplete="off">
					<button class="command-prompt" type="button" aria-label="展开对话记录" title="展开对话记录" aria-controls="command-output" aria-expanded="false" disabled>❯</button>
					<input class="command-input" type="text" aria-label="输入问题或命令" aria-describedby="command-hint" placeholder="${firstQuestion}" spellcheck="false" autocapitalize="off" autocorrect="off" enterkeyhint="go">
					<button class="command-submit" type="submit" aria-label="发送" title="发送">
						<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M18 5v6a2 2 0 0 1-2 2H6m4-4-4 4 4 4"/></svg>
					</button>
				</form>
				<span class="sr-only" id="command-hint">按回车发送，用上下方向键找回之前的输入，按 Esc 收起记录。</span>
			</div>`
		this.output = root.querySelector<HTMLElement>(".command-output")!
		this.input = root.querySelector<HTMLInputElement>(".command-input")!
		this.prompt = root.querySelector<HTMLButtonElement>(".command-prompt")!
		const options = { signal: this.listeners.signal }
		this.prompt.addEventListener("click", () => {
			if (this.output.hidden) this.showOutput()
			else this.collapse()
		}, options)
		this.input.addEventListener("compositionstart", () => { this.composing = true }, options)
		this.input.addEventListener("compositionend", () => { this.composing = false }, options)
		this.input.addEventListener("keyup", () => { this.imeKey = false }, options)
		this.input.addEventListener("input", () => { this.cursor = this.history.length }, options)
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
			this.input.setSelectionRange(this.input.value.length, this.input.value.length)
		}, options)
		root.querySelector("form")!.addEventListener("submit", event => {
			event.preventDefault()
			const line = this.input.value.trim()
			if (!line || this.composing || this.imeKey) return
			if (this.history.at(-1) !== line) this.history.push(line)
			this.cursor = this.history.length
			this.input.value = this.draft = ""
			this.showOutput()
			const echo = document.createElement("div")
			echo.className = "command-echo"
			echo.textContent = `❯ ${line}`
			this.append(echo)
			execute(line)
		}, options)
	}

	private showOutput(): void {
		this.dismissed = false
		this.output.hidden = false
		this.prompt.setAttribute("aria-expanded", "true")
		this.prompt.setAttribute("aria-label", "收起对话记录")
		this.prompt.title = "收起对话记录"
		this.output.scrollTop = this.output.scrollHeight
	}

	private append(node: HTMLElement): void {
		const atBottom = this.output.scrollHeight - this.output.scrollTop - this.output.clientHeight < 4
		this.output.append(node)
		this.prompt.disabled = false
		if (this.output.hidden && !this.dismissed) this.showOutput()
		else if (atBottom) this.output.scrollTop = this.output.scrollHeight
	}

	write(text: string): void {
		const line = document.createElement("div")
		line.textContent = text
		this.append(line)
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
		line.append(anchor)
		this.append(line)
	}

	clear(): void {
		this.output.replaceChildren()
		this.hideOutput()
		this.prompt.disabled = true
	}

	private hideOutput(): void {
		this.dismissed = true
		this.output.hidden = true
		this.prompt.setAttribute("aria-expanded", "false")
		this.prompt.setAttribute("aria-label", "展开对话记录")
		this.prompt.title = "展开对话记录"
	}

	collapse(): void {
		this.hideOutput()
		if (document.activeElement instanceof HTMLElement && this.root.contains(document.activeElement)) {
			document.activeElement.blur()
		}
	}

	suggest(example = firstQuestion): void {
		this.input.placeholder = example
	}

	focus(): void {
		this.input.focus({ preventScroll: true })
	}

	dispose(): void {
		this.listeners.abort()
		this.root.replaceChildren()
	}
}
