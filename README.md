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

A conversation can start like this:

```text
❯ 看看你做过的项目
❯ 打开第二个
❯ 我想给你写邮件聊聊这个项目
```

The sandbox returns a numbered list from the portfolio. The second turn opens the corresponding repository in a new tab. Back in the terminal, the third turn prepares an editable draft with that project's name and URL and hands it to the visitor’s mail handler. The terminal keeps a draft link if the browser needs another click. Project references belong to the current tab. Reloading the page or entering `重新开始` starts a fresh conversation.

Local intent matching handles these conversations without downloading a model. The following commands are also available.

| Command | Action |
| --- | --- |
| `help` | List common commands. |
| `whoami`, `experience`, `projects`, `contact` | Read the profile, work history, project list or contact details. |
| `open <id>` | Open a link listed by the terminal. |
| `mail [subject]` | Open the default mail client with a draft. Add a body after a vertical bar. |
| `intro <project>` | Draft an introduction about a listed project, for example `intro jiratata`. |
| `scan` | Run the sandbox check in an iframe and worker. |
| `status`, `trace` | Inspect the current runtime or recent tool events. |
| `view [id]` | List cameras or choose a view such as `hall`, `bridge`, `magi`, `vice` or `lift`. |
| `lift` | Move to the bridge lift and call its car. |
| `init`, `run <prompt>` | Initialize the browser model or submit a task. |
| `cancel` | Cancel the pending prompt or current task. A model download already in progress continues. |
| `clear` | Clear terminal output. |

Short aliases include `关于` for `whoami`, `项目` for `projects` and `叫电梯` for `lift`. Press `/` to focus the terminal.

The model loads on demand for `init` or `run`. Its first use downloads quantized SmolLM2-135M-Instruct. Portfolio commands and sandbox checks work independently of the model.

## Scene controls

Drag to orbit and scroll or pinch to zoom. Click the physical bridge lift panel to call the car. Open a camera directly with a URL such as `/?view=vice-bay` or `/?view=bridge-deck`.

The camera starts touring after 18 seconds of inactivity. Typing in the terminal pauses touring. The scene respects reduced-motion preferences. When WebGL2 is unavailable, the instruments use Canvas2D and keep the same agent session.
