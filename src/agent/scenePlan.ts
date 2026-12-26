import type { SceneEdit, SceneNode, Vec3 } from "../engine/CommandStage"

// These are noun labels for objects, not actions. The real set of addresses,
// property types and values always comes from the current renderer.
const labels: Record<string, string[]> = {
	"key-light": ["主灯", "主光", "主光源", "main light"],
	"rim-light": ["轮廓光", "轮廓灯", "背光灯"],
	"ambient-light": ["环境光", "环境灯"], "chart-light": ["图桌灯"],
	"bridge": ["舰桥"], "chart-table": ["图桌", "战术桌"], "command-tower": ["指挥塔"],
	"bridge-lift": ["舰桥电梯", "电梯"], "terminal": ["终端大屏"],
	"magi-01": ["一号机", "1号机"], "magi-02": ["二号机", "2号机"], "magi-03": ["三号机", "3号机"],
	"pod-1": ["舰长席", "舰长座椅", "captain's seat", "captain seat", "captain's chair"],
	"pod-2": ["副舰长席", "副舰长座椅", "副长席", "副官席", "deputy's seat", "first officer's seat", "deputy seat"],
	"pod-9": ["舵手席", "操舵席", "驾驶席", "helm seat", "helmsman's seat", "pilot seat"],
	checkpoint: ["检查站", "联邦检查站", "检查点", "fbc checkpoint"],
	relay: ["现场终端", "中继站", "field terminal", "field relay"],
	skyline: ["天际线", "倒悬天际线", "楼群", "倒悬的楼群", "倒悬的建筑", "inverted skyline"],
	avenue: ["街道", "大道", "street"], cab: ["出租车", "黄色出租车", "taxi", "yellow cab"],
	signal: ["共振信号", "异常光柱", "光柱", "resonance signal", "light beam"],
	debris: ["碎片", "残骸", "漂浮物", "rubble"],
	hotline: ["红色电话机", "红色电话", "红色的电话机", "红色的电话", "红电话", "电话机", "电话", "热线", "热线电话", "红色热线电话", "red telephone", "red phone", "red hotline", "telephone", "phone"],
	switchboard: ["总机", "电话总机", "交换机", "接线台", "通信控制台", "通讯控制台", "switch board", "telephone exchange"],
	tubes: ["气动管道", "气动管", "传输管道", "气动邮管", "邮管", "pneumatic tubes", "mail tubes"],
	archive: ["档案柜", "档案架", "档案", "archives", "filing cabinets", "filing cabinet"],
	grid: ["网格投影", "全息网格", "坐标网格", "网格"], heat: ["热力图", "等高线"],
	traffic: ["流量图"], diamond: ["菱形网格"], camera: ["相机", "镜头", "摄像机"],
	room: ["雾气", "雾效", "fog"],
}
for (const [i, numeral] of ["一", "二", "三", "四", "五", "六", "七", "八", "九"].entries()) {
	const n = i + 1
	const aliases = labels["pod-" + n] ??= []
	// The two-digit stencils on the seat backs share the pod's numeric ID.
	for (const number of [String(n), "0" + n]) {
		aliases.push("seat " + number, "station " + number, "操作席" + number, number + "号操作席", number + "号座舱")
	}
	aliases.push(numeral + "号操作席", numeral + "号座舱", "pod 0" + n, "pod-0" + n)
}
const shapes: Record<string, string[]> = {
	box: ["cube", "立方体", "方块", "正方体"], sphere: ["ball", "球体", "圆球", "小球"],
	ring: ["torus", "圆环", "光环"], cone: ["圆锥", "锥体"],
}
const colors: Record<string, string[]> = {
	"#ff0000": ["red", "红色"], "#00ff00": ["green", "绿色"], "#0000ff": ["blue", "蓝色"],
	"#00ffff": ["cyan", "青色"], "#ffa500": ["orange", "橙色"], "#ffffff": ["white", "白色"],
	"#ffff00": ["yellow", "黄色"], "#800080": ["purple", "紫色"], "#ff00ff": ["magenta", "品红色"],
}

function entity(text: string, ids: string[], aliases: Record<string, string[]>) {
	let match: { id: string; literal: string } | undefined
	for (const id of ids) {
		for (const literal of [id, id.replaceAll("-", " "), ...aliases[id] ?? []]) {
			if (match && match.literal.length >= literal.length) continue
			const start = text.indexOf(literal)
			if (start === -1) continue
			const end = start + literal.length
			if (/[a-z0-9]/.test(literal[0]) && /[a-z0-9-]/.test(text[start - 1] ?? "")) continue
			if (/[a-z0-9]/.test(literal.at(-1)!) && /[a-z0-9-]/.test(text[end] ?? "")) continue
			match = { id, literal }
		}
	}
	return match
}

// These describe relations to an arbitrary subject. A newly created object
// participates in exactly the same grammar as a built-in assembly.
export const relations = {
	hide: ["hide object / hide the object / make object invisible", "隐藏物体 / 把物体隐藏 / 让物体消失"],
	show: ["show object again / unhide object / reveal object", "显示物体 / 重新显示物体 / 把物体显示出来"],
	read: ["inspect object / read object properties / what is the position of object", "查看物体的属性 / 物体的位置 / 读取物体状态"],
	focus: ["focus on object / frame object / look at object", "聚焦物体 / 把镜头对准物体 / 近看物体"],
	remove: ["delete object / remove object", "移除物体 / 删除物体 / 删掉物体"],
	change: ["move object / rotate object by 1 / turn object red / change object color / add a shape / create a shape above object / set object intensity to 1 / scale object by 1", "移动物体 / 旋转物体 / 设置物体的强度 / 把物体改成红色 / 物体放大1倍 / 把物体的不透明度调到1% / 添加一个方块 / 在物体上方放一个形状 / 在物体上方1米创建一个形状"],
	keep: ["don't move object / do not change object to red / don't add a shape / do not hide object / don't rotate object / don't remove object", "不要改动物体 / 别移动物体 / 不要隐藏物体 / 不要把物体改成红色 / 不要旋转物体 / 不要创建形状 / 别动了"],
	other: ["object / object view / switch to the object / call the object / take me to the object / show me the object / look up at the object / look down the object / look along the object / email you about object / open object", "物体 / 物体视角 / 切到物体 / 镜头切到物体 / 切换到物体 / 呼叫物体 / 带我去物体 / 看看物体 / 去物体 / 打开物体 / 叫物体 / 介绍物体上的人"],
}

type Select = (text: string, samples: Record<string, string[]>) => Promise<string>
type Decode = (label: string, prefix: string, tokens: string[]) => Promise<string>
const fieldExamples = [
	`Move object to (2, 3, 1) => position
Move object up by 0.4 => position
Set object intensity to 0.4 => intensity
Spin object around X by 10 degrees => rotation
Scale object by 3 => scale
Set object opacity to 45% => opacity
Turn object red => color
Point object at (1,2,3) => target
Set object field of view to 50 => lens
Set object fog density to 0.01 => density
Don't change object => none
Rotate object about Y => rotation
`,
	`让物体向上平移0.8米 => position
把物体移动到(1,2,3) => position
物体移到 (5, 1, 2) => position
物体的亮度调到0.6 => intensity
将物体放大2倍 => scale
让物体绕X轴旋转47度 => rotation
把物体的透明度设成45% => opacity
把物体变成红色 => color
让物体看向(1,2,3) => target
物体视野角度改为50度 => lens
物体的密度设为0.03 => density
不要改动物体 => none
让物体下降3米 => position
`,
]
// A common coordinate frame for translation and relative placement. Vary
// just the axis between candidates, so phrasing doesn't bias a direction.
const axes: Array<[Vec3, string, string, string]> = [
	[[0, 1, 0], "up", "above", "上"], [[0, -1, 0], "down", "below", "下"],
	[[-1, 0, 0], "left", "left of", "左"], [[1, 0, 0], "right", "right of", "右"],
	[[0, 0, 1], "forward", "in front of", "前"], [[0, 0, -1], "back", "behind", "后"],
]
export const motion = Object.fromEntries(axes.map(([, dir, , cn]) => [dir, [
	`move object ${dir} by 1 / move the object ${dir} by 1 / move object ${dir} 1 / shift object ${dir} / ${dir}`,
	`让物体向${cn}移动1米 / 把物体往${cn}移1米 / 把物体向${cn}移动1米 / 物体${cn}移1 / 让物体${cn}移1米`,
]]))
motion.up[0] += " / lift object by 1 / raise object"
motion.down[0] += " / lower object by 1"
motion.up[1] += " / 让物体上升1米"
motion.down[1] += " / 让物体下降1米"
export const placement = Object.fromEntries(axes.map(([, dir, prep, cn]) => [dir, [
	`add a shape 1 meters ${prep} object / create a shape 1 ${prep} the object / put a shape ${prep} object / ${prep} object`,
	`在物体${cn}方1米创建一个形状 / 在物体${cn}方1米放一个形状 / 在物体${cn}方放一个形状 / 物体${cn}方`,
]]))
const directions = Object.fromEntries(axes.map(([v, dir]) => [dir, v]))

export async function planEdit(prompt: string, nodes: SceneNode[], last: string | undefined, decode: Decode, select: Select): Promise<SceneEdit | "keep" | undefined> {
	const zh = /\p{Script=Han}/u.test(prompt)
	const object = zh ? "物体" : "object"
	let text = prompt.toLowerCase()
	const shape = entity(text, Object.keys(shapes), shapes)
	const ref = entity(text, nodes.map(n => n.id), labels)
	const previous = last ? entity(text, [last], { [last]: ["it", "this object", "它", "这个物体"] }) : undefined
	const subject = ref ?? previous
	if (!shape && !subject) return
	if (subject) text = text.replace(subject.literal, object)
	const node = nodes.find(n => n.id === subject?.id)
	const tint = entity(text, Object.keys(colors), colors)
	const color = text.match(/#[a-f0-9]{6}(?![a-f0-9])/)?.[0] ?? tint?.id
	const numbers = (text.replace(/#[a-f0-9]{6}/g, "").match(/[-+]?(?:\d*\.)?\d+/g) ?? []).map(Number)
	const n = numbers[0]
	const triplet = numbers.length === 3 ? numbers as Vec3 : undefined
	// Keep the coordinate payload out of the model's property decision.
	// A sign or an extra decimal place must not change "move" into "aim".
	const intent = triplet ? text.replace(/[-+]?(?:\d*\.)?\d+/g, "1").replace(/1\s*[,，]\s*1\s*[,，]\s*1/, "2, 3, 1") : text
	const word = async (prefix: string, tokens: string[]) => decode("Planning scene edit", prefix + intent.slice(0, 260) + " =>", tokens)
	// A general room report includes the lift, lighting and crew. The root
	// object's editable fields describe only the atmosphere.
	if (subject?.literal === "room" && !color && !numbers.length && !shape) return
	const masked = shape ? text.replace(shape.literal, zh ? "形状" : "shape").replace(tint?.literal ?? color ?? "", "") : text
	const normalized = masked.replace(/#[a-f0-9]{6}/g, zh ? "红色" : "red").replace(/[-+]?(?:\d*\.)?\d+/g, "1")
	const relation = await select(normalized, relations)
	if (relation === "keep") return "keep"
	if (node?.id === "camera" && !shape && !triplet && !/fov|field of view|视场角|视野角|metres?|meters?|米/.test(text)) {
		if (relation === "read" && !numbers.length) return { op: "read", id: node.id }
		return
	}
	if (shape) {
		const op = await word(zh ? "新建一个球体 => create\n不要创建方块 => none\n在(1,2,3)放一个圆环 => create\n"
			: "Add a blue sphere => create\nDon't create a cube => none\nPlace a ring at (0,1,2) => create\n", ["create", "none"])
		if (op !== "create") return
		let i = 1
		while (nodes.some(item => item.id === shape.id + "-" + i)) i++
		const target = nodes.find(item => item.id === "camera")?.fields.target
		let position = triplet ?? (Array.isArray(target) ? target : [0, 4, 0] as Vec3)
		if (node && !triplet && Array.isArray(node.fields.position)) {
			const side = await select(normalized.replace(/\s+/g, " "), placement)
			if (!side) throw new Error(zh ? "请说明相对物体的方向或给出三个坐标。" : "Give a direction from the object or three coordinates.")
			position = node.fields.position.map((x, i) => x + directions[side][i] * (n ?? 1.5)) as Vec3
		}
		return { op, shape: shape.id, id: shape.id + "-" + i, color: color ?? "#48ffe3", position, size: !node && numbers.length === 1 ? n : 1 }
	}
	if (!node) return
	const { id, fields } = node
	if (!numbers.length && !color) {
		const op = relation
		if (op === "hide" || op === "show") return { op: "set", id, field: "visible", value: op === "show" }
		if (op === "read" || op === "focus" || op === "remove") return { op, id }
		return
	}

	const axis = text.match(/(?:^|[^a-z])([xyz])(?:[^a-z]|$)/i)?.[1]
	const hints = entity(text, Object.keys(fields), {
		intensity: ["brightness", "亮度", "强度"], density: ["密度"], opacity: ["不透明度", "透明度"],
		fov: ["视场角", "视野角", "field of view"], scale: ["比例", "倍"],
		rotation: ["degrees", "degree", "°"], position: ["meters", "metres", "米"], target: ["目标点"],
	})
	const choices = Object.keys(fields).filter(key => {
		if (color) return key === "color"
		if (hints && !triplet) return key === hints.id
		if (triplet) return Array.isArray(fields[key])
		if (axis) return key === "rotation" || key === "position" || key === "scale"
		return typeof fields[key] === "number" || Array.isArray(fields[key])
	})
	if (!choices.length) throw new Error(id + (zh ? " 可调整的属性有 " : " exposes ") + Object.keys(fields).join(", "))
	const code = await word(fieldExamples[Number(zh)], [...choices.map(f => f === "fov" ? "lens" : f), "none"])
	if (code === "none") return
	const field = code === "lens" ? "fov" : code
	if (!choices.includes(field)) return
	if (field === "color" && color) return { op: "set", id, field, value: color }
	if (triplet) return { op: "set", id, field, value: triplet }
	if (numbers.length !== 1) return
	const amount = text.includes("%") ? n / 100 : n
	const dim = axis ? "xyz".indexOf(axis) : -1
	if (field === "scale") {
		const value: Vec3 = [amount, amount, amount]
		if (dim !== -1) for (let i = 0; i < 3; i++) if (dim !== i) value[i] = 1
		return { op: "multiply", id, field, value }
	}
	if (field === "rotation" || field === "position") {
		let vector: Vec3 = [0, 0, 0]
		if (axis || field === "rotation") vector[dim === -1 ? 1 : dim] = n
		else {
			const direction = await select(normalized, motion)
			if (!direction) throw new Error(zh ? "请说明移动方向或给出三个坐标。" : "Give a direction or three coordinates.")
			vector = directions[direction].map(x => x * n) as Vec3
		}
		return { op: "add", id, field, value: vector }
	}
	return { op: "set", id, field, value: amount }
}
