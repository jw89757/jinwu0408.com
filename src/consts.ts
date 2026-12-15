// 全站共用的信息都在这里改。页面上的固定文字（中英两版）在 src/i18n.ts。

export const SITE = {
	title: 'Jin Wu',
	description: 'Jin Wu, machine learning engineer. Notes on work and projects, plus ideas and reviews from stock trading.',
	lang: 'en',
};

// 导航（文字在 src/i18n.ts 里）
export const NAV = [
	{ href: '/', key: 'home' },
	{ href: '/about/', key: 'about' },
	{ href: '/projects/', key: 'projects' },
	{ href: '/trading/', key: 'trading' },
	{ href: '/blog/', key: 'blog' },
] as const;

// 不想放的链接留空字符串即可，页面上会自动隐藏。
export const LINKS = [
	{ label: 'GitHub', href: 'https://github.com/jw89757' },
	{ label: 'LinkedIn', href: 'https://www.linkedin.com/in/jin0408/' },
	{ label: 'X / Twitter', href: '' },
	{ label: 'Email', href: '' }, // 例如 mailto:hi@jinwu0408.com
	{ label: 'RSS', href: '/rss.xml' },
];

// 经历：从新到旧。首页「经历」时间线和关于页都从这里读。
type Entry = { period: string; title: string; org: string; place?: string; href?: string; note?: string; tags?: string[] };
// 每一条的 en 里是英文版要替换的字段（没写的沿用中文那一份）
export const EXPERIENCE: (Entry & { en?: Partial<Entry> })[] = [
	{
		period: '2025 — 现在',
		title: 'Senior Machine Learning Engineer',
		org: 'Hinge',
		place: '纽约',
		href: 'https://hinge.co',
		note: '约会推荐算法。搭建 Semantic ID 模型，并探索生成式推荐。',
		tags: ['推荐系统', 'Semantic ID', '生成式推荐'],
		en: {
			period: '2025 — Present',
			place: 'New York',
			note: 'Dating recommendations. Built a Semantic ID model and explored generative recommendation.',
			tags: ['Recommender systems', 'Semantic ID', 'Generative recommendation'],
		},
	},
	{
		period: '2023 — 2025',
		title: 'Machine Learning Engineer',
		org: 'TikTok 电商推荐',
		place: '圣何塞',
		href: 'https://www.tiktok.com',
		note: '开发用户复购模型、新用户和新商品的冷启动算法，以及 i2i 召回。',
		tags: ['推荐系统', '冷启动', 'i2i 召回'],
		en: {
			org: 'TikTok E-commerce Recommendation',
			place: 'San Jose',
			note: 'Developed the repurchase model, cold-start algorithms for new users and new products, and item-to-item (i2i) retrieval.',
			tags: ['Recommender systems', 'Cold start', 'i2i retrieval'],
		},
	},
	{
		period: '2022 — 2023',
		title: 'Machine Learning Engineer',
		org: 'TikTok 治理与体验（GNE）',
		place: '圣何塞',
		href: 'https://www.tiktok.com',
		note: '图搜：用图像 embedding 检索相似商品、识别仿冒；多模态模型：校验商品图文是否一致。',
		tags: ['图搜', '多模态'],
		en: {
			org: 'TikTok Governance & Experience (GNE)',
			place: 'San Jose',
			note: 'Image search: image embeddings to find similar and counterfeit products. Multimodal models that check whether product images match their descriptions.',
			tags: ['Image search', 'Multimodal'],
		},
	},
	{
		period: '2021 — 现在',
		title: '中士',
		org: '加州陆军国民警卫队（CANG）',
		note: '在加州陆军国民警卫队服役，现为中士。',
		en: {
			period: '2021 — Present',
			title: 'Sergeant',
			org: 'California Army National Guard (CANG)',
			note: 'Serving in the California Army National Guard, currently as a Sergeant.',
		},
	},
	{
		period: '2021 — 2022',
		title: 'Machine Learning Engineer',
		org: 'Clobotics',
		place: '西雅图',
		note: '零售计算机视觉。优化商品检索 embedding 模型，用聚类实时识别新品，用模型预筛大幅降低标注成本。',
		tags: ['计算机视觉', 'Embedding'],
		en: {
			place: 'Seattle',
			note: 'Computer vision for retail. Improved the product retrieval embedding model, used clustering to detect new products in real time, and cut labeling cost substantially with model pre-screening.',
			tags: ['Computer vision', 'Embedding'],
		},
	},
	{
		period: '2021',
		title: 'Machine Learning Engineer',
		org: 'Soter AI',
		place: '圣地亚哥',
		note: '无人机双机协同：YOLOv5 实时目标检测，用 OpenCV 做测距替代昂贵的深度相机，用强化学习做路径规划。',
		tags: ['目标检测', '强化学习'],
		en: {
			place: 'San Diego',
			note: 'Two-drone cooperation: real-time object detection with YOLOv5, OpenCV-based distance estimation in place of expensive depth cameras, and reinforcement learning for path planning.',
			tags: ['Object detection', 'Reinforcement learning'],
		},
	},
];

export const EDUCATION = [
	{ period: '2021', title: '硕士 · 机器学习与数据科学', org: 'UC San Diego', en: { title: 'M.S. · Machine Learning & Data Science' } },
	{ period: '2020', title: '本科 · 电子工程（辅修商科）', org: 'UC San Diego', en: { title: 'B.S. · Electrical Engineering (minor in Business)' } },
];

/** 取某种语言的经历/教育列表 */
export function inLang<T extends { en?: Partial<T> }>(list: T[], lang: 'zh' | 'en'): T[] {
	return lang === 'en' ? list.map((e) => ({ ...e, ...e.en })) : list;
}
