# Siyn Ma’s MAGI control room

An interactive portfolio built with TypeScript, Vite and Three.js. Ask the terminal about Siyn’s work or how to get in touch. The control room’s three instruments show agent activity.

## Run locally

Use Node.js 22.12 or newer and pnpm. Install the dependencies and start Vite.

```sh
pnpm install
pnpm dev
```

To type-check and build the static site in `dist/`, then serve that build locally, run the following.

```sh
pnpm build
pnpm preview
```

## Terminal

Try these three turns in the same tab.

```text
❯ Show me your projects
❯ Open the second one
❯ I'd like to email you about this project
```

The sandbox returns a numbered list from the portfolio. The second turn can open the chosen repository in a new tab. Back in the terminal, the third turn prepares an editable draft with that project's name and URL. The terminal retains a link to the verified destination so visitors can open the tab or draft themselves if their browser requires another click. Reload the page or enter `/cancel` to clear the conversation context.

Opening the page starts SmolLM2-135M-Instruct in a browser worker. The first visit downloads the quantized model. Later visits reuse the browser cache when available. The terminal unlocks when the model and sandbox are both ready. If startup fails, use **Retry** in the terminal.

Natural-language questions in English and Chinese go to the local agent. Project references, such as “the second one” or “这个项目”, use the current tab’s conversation. The terminal shows tool activity and results.

Use a slash command for a direct operation.

| Command | Action |
| --- | --- |
| `/help`, `/help zh` | Read the command reference in English or Chinese. |
| `/whoami`, `/experience`, `/projects`, `/contact` | Read the profile, work history, project list or contact details from the sandbox. |
| `/open <id>` | Open a destination from the portfolio, such as `/open github`. |
| `/mail [subject]` | Open an editable draft. Add a body after a vertical bar. |
| `/intro <project>` | Draft an introduction about a listed project, for example `/intro jiratata`. |
| `/scan` | Run the sandbox check in an iframe and worker. |
| `/trace`, `/status` | Inspect tool events or the runtime state. |
| `/view [id]`, `/lift` | List cameras, switch to a view such as `/view bridge`, or call the bridge lift. |
| `/run <prompt>` | Send the prompt through the same agent as ordinary conversation. |
| `/cancel`, `/clear` | Reset the conversation or clear the visible terminal output. |

Ordinary input, including single words such as “projects” or “lift”, goes to the agent. When it asks for clarification, choose an option or type a reply in the same terminal. The exact keyboard shortcuts `?`, `cancel` and `clear` operate the terminal directly. Press `/` to start a command, the backtick key to focus the input, or Escape to hide the conversation.

## Scene controls

From `/?view=bridge-axis`, the low front-wall terminal shows the live input line, recent CLI output and startup status. The suspended terrain above the basin shows tool latency and traffic. The bridge table and operator monitors read the three MAGI circuits.

Try `Call the elevator; report the current room state`. The agent reads the control-room skill and chooses tools locally with SmolLM2. The second step reads the car and door state from the scene. You can also ask for a camera position, a duty for one crew group, a lighting setting or a holographic layer.

The numbered choices resolve uncertainty within the current task. After a selection, the agent continues from the latest tool result. Use `/trace` to inspect the calls and their measured durations.

Drag to orbit and scroll or pinch to zoom. Click the physical bridge lift panel to call the car. Open a camera directly with a URL such as `/?view=vice-bay` or `/?view=bridge-deck`.

The camera holds its position while idle. Ask the terminal to change viewpoints or move the camera manually. The scene respects reduced-motion preferences. When WebGL2 is unavailable, the instruments use Canvas2D and keep the same agent session.
