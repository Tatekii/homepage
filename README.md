# Siyn Ma’s MAGI control room

An interactive portfolio built with TypeScript, Vite and Three.js. Ask the terminal about Siyn’s work or how to get in touch. Four interactive spaces show the same live agent session.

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

SmolLM2 compares English and Chinese requests with examples in the control-room skill on your device. Clear requests run immediately. Project references such as “the second one” or “这个项目” use the current tab’s conversation.

The terminal shows elapsed time, tool activity and results. Press Enter during a request to queue one more. Editing the queued line or clicking **Queued ×** keeps it as an unsent draft. **Stop** cancels the current request and preserves the draft and earlier project selection.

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
| `/scene [nerv\|wunder\|control\|resonant]` | Go to a scene. Omit the name to cycle through all four. |
| `/view [id]`, `/lift` | List cameras, switch to a view such as `/view bridge`, or call the bridge lift. |
| `/run <prompt>` | Send the prompt through the same agent as ordinary conversation. |
| `/stop`, `/cancel`, `/clear` | Stop the current request, reset the conversation or clear the visible terminal output. |

Ordinary input, including single words such as “projects” or “lift”, goes to the agent. When it asks for clarification, choose an option or type a reply in the same terminal. The exact keyboard shortcuts `?`, `cancel` and `clear` operate the terminal directly. Press `/` to start a command, the backtick key to focus the input, or Escape to hide the conversation.

## Scene controls

Select **NERV**, **WUNDER**, **CONTROL** or **RESONANT** in the terminal. Try “Take me to the Wunder bridge”, “Take me to the Oldest House”, “Take me to Manhattan” or “Back to NERV”. Switching keeps the conversation and local model running. Each scene remembers its camera, lighting, objects and undo history until reload. Use `/view` for the current camera list.

Open `/?scene=wunder` for the battle bridge or `/?scene=wunder&view=captain` for the captain's view. Use `/view panorama` to see all nine stations, `/view profile` for the suspension arms or `/view lectern` and `/view underdeck` for the watch deck from above and below. The close-ups are `crew`, `watch`, `operator`, `shoulder`, `pod-side` and `pod-front`. The ship cruises above a red sea while your camera stays in place. Try `/view helm` for a clear view of the passing clouds. Ask “Turn up the lights” for daylight or “Reset lights” for the tactical display. The exterior pauses when you switch rooms or enable reduced motion on your device.

Open `/?scene=control` for the Oldest House communications hall. Click the red telephone to inspect it and click again to return. Try “Show me the switchboard” after a conversation to see recent messages and the input line on the CRT. The dispatch lamps show model and sandbox startup progress, then message and event counts. The seven views are `communications`, `hotline`, `switchboard`, `mailroom`, `threshold`, `gallery` and `reverse`.

Open `/?scene=resonant` to look down the avenue from the Manhattan checkpoint. Try “看看倒悬的天际线” for the inverted skyline or “看看现场终端” for a live view of the session on the field terminal. The seven views are `manhattan`, `inversion`, `checkpoint`, `avenue`, `relay`, `gallery` and `reverse`.

Ask “Show me the crew” to see the checkpoint staff. Try “Have the patrol report”, then “What are the crew doing?” to check each assignment. The field teams are the guards (`watch`), survey team (`chart`), patrol (`service`) and terminal operators (`console`). Say “Resume normal duties” to return everyone to their routines.

In either Control scene, each radio needle follows the corresponding CRT meter. The four instruments measure message count, latest recorded latency, event count and model progress. The display retains the measured value when the needle reaches the end of its scale. At the field checkpoint the patch panel follows model startup, then shows the phases of the six most recent events.

The Three.js scene lives in a sandboxed iframe with an opaque origin. The terminal and local model communicate with it over a private message channel. Before each step, the planner reads the current object IDs, properties and values. SmolLM2 interprets the request locally. The renderer validates each structured edit and reports the result. It never runs model-generated JavaScript.

Try these requests in order, changing the distances or the color as you go.

1. `List scene objects`
2. `Inspect magi-02`
3. `Add a cyan ring 2.35 meters above magi-02`
4. `Move it up by 0.35`
5. `Undo`

Use IDs such as `bridge/0` or `pod-7` to reach individual parts. Positions use world coordinates and rotations use local degrees. You can add boxes, spheres, rings and cones. Hide built-in objects or remove objects you created. Each room allows 32 added objects and keeps the last 24 graph edits for undo. Reloading restores the original room.

From `/?view=bridge-axis`, the low front-wall terminal shows the live input line, recent CLI output and startup status. The suspended terrain above the basin shows tool latency and traffic. The bridge table and operator monitors read the three MAGI circuits.

Try `Call the elevator; report the current room state`. The agent reads the control-room skill and chooses tools locally with SmolLM2. The second step reads the car and door state from the scene. You can also ask for a camera position, a duty for one crew group, a lighting setting or a holographic layer.

Try `Take me to the bridge`, then `zoom in` or `rotate left by 45 degrees`. Use `/trace` to inspect the calls and their measured durations. If a request needs more detail, you can answer the question or start a different request.

Drag to look around, including from the captain’s seat and the `watch` close-up. The Manhattan street, Communications hall and Wunder bridge support full turns. Drag in the NERV `hall` or Wunder `panorama` to orbit the whole room. Right-drag or use two fingers to pan. Scroll or pinch to zoom. Close-ups keep the camera clear of crew and equipment. Select a view again to restore its framing. Click the physical bridge lift panel to call the car. Open a camera directly with a URL such as `/?view=vice-bay` or `/?view=bridge-deck`.

The camera holds its position while idle. Ask the terminal to change viewpoints or move the camera manually. The scene respects reduced-motion preferences. When WebGL2 is unavailable, the instruments use Canvas2D and keep the same agent session.

## Skill examples

The worker downloads SmolLM2 from Hugging Face, with a pinned ModelScope copy as a fallback. Each Q4 export has a matching index of public examples. The browser loads only the matching index, runs each visitor request locally and computes any missing examples on demand. New examples work without a rebuild of the index.

To refresh these optional assets, pass the corresponding local model directories to the generator.

```sh
node scripts/index-skills.mjs /path/to/huggingface-export
node scripts/index-skills.mjs /path/to/modelscope-export --mirror
```
