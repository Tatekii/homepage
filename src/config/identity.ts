export interface SocialLink {
	readonly label: string
	readonly href: string
}

export const PROFILE = {
	name: "Siyn Ma",
	cnName: "马思引",
	role: "AI Agent & Frontend Engineering Lead · Senior Full-Stack Engineer",
	location: "Shenzhen, CN",
	languages: ["Mandarin (Native)", "English (Working)"],
	arc: [
		"2025.08–Now · AI Agent & Frontend Lead @ AIRI (AIRILoci / AIRILab)",
		"2022–2024 · FinTech Low-Code Platform & Oracle Migration",
		"2021–2022 · GIS Micro-Frontends (Vue / Qiankun / Mapbox)",
		"2016–2018 · Avionics Engineer @ Shenzhen Airlines",
	],
	focus: [
		"Agent Runtimes, Skills/Tools & Isolated Sandboxes (Mastra / AI SDK / OpenClaw)",
		"Interactive Canvas & Real-Time Graphics (WebGL2 / Konva / ThreeRT)",
		"Multi-Region Full-Stack Delivery (CN/EU/US · TypeScript / Node / Electron)",
	],
	education: "B.Eng. Mechanical Design & Automation · Northwestern Polytechnical University",
} as const

export const IDENTITY = {
	email: "mrtatekii33@gmail.com",
	siteUrl: "https://siynspace.netlify.app",
} as const

// Public destinations from the homepage's project cards and contact links.
export const PORTFOLIO_TARGETS = {
	jiratata: { label: "JiraTata", href: "https://github.com/Tatekii/jiratata",
		summaryZh: "项目管理工具，支持看板、日历和工作区。使用 Next.js、Appwrite 和 Hono。",
		summary: "Project management with boards, calendars and workspaces. Next.js · Appwrite · Hono." },
	"big-tube": { label: "Big Tube", href: "https://github.com/Tatekii/big-tube",
		summaryZh: "全栈视频分享平台，使用 Next.js、Mux、tRPC、Redis 和 Drizzle。",
		summary: "Full-stack video sharing. Next.js · Mux · tRPC · Redis · Drizzle." },
	"fun-pump": { label: "Fun Pump", href: "https://github.com/Tatekii/fun-pump",
		summaryZh: "Meme 代币众筹平台，使用 Solidity、Hardhat、Next.js 和 Wagmi。",
		summary: "Meme token crowdfunding platform. Solidity · Hardhat · Next.js · Wagmi." },
	"online-clothing": { label: "Online Clothing", href: "https://github.com/Tatekii/online-clothing",
		summaryZh: "在线服装商店，使用 React、Chakra UI、Formik 和 Firebase。",
		summary: "Online storefront. React · Chakra UI · Formik · Firebase." },
	homepage: { label: "Command center homepage", href: IDENTITY.siteUrl },
	github: { label: "GitHub", href: "https://github.com/Tatekii" },
	linkedin: { label: "LinkedIn", href: "https://www.linkedin.com/in/%E6%80%9D%E5%BC%95-%E9%A9%AC-518a932a3/" },
	blog: { label: "Siyn’s Space", href: "https://github.com/Tatekii/Siyn-s-Space" },
} as const
