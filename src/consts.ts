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
		note: '约会推荐算法。搭建 Semantic ID 模型，把用户资料编码成离散的语义 ID，让召回和排序共用同一套表示；并在此基础上探索生成式推荐，让模型直接生成要推荐的对象。另外搭建了特征 ETL 流水线，整合旧特征、补充新特征，并加上自动数据校验。',
		tags: ['推荐系统', 'Semantic ID', '生成式推荐', '特征工程'],
		en: {
			period: '2025 — Present',
			place: 'New York',
			note: 'Dating recommendations. Built a Semantic ID model that encodes user profiles as discrete semantic tokens shared across retrieval and ranking, and on top of it explored generative recommendation, where the model generates the candidates to recommend directly. Also built an ETL and feature pipeline that consolidated legacy features, added new ones, and runs active data checks.',
			tags: ['Recommender systems', 'Semantic ID', 'Generative recommendation', 'Feature pipelines'],
		},
	},
	{
		period: '2023 — 2025',
		title: 'Machine Learning Engineer',
		org: 'TikTok 电商推荐',
		place: '圣何塞',
		href: 'https://www.tiktok.com',
		note: '端到端开发用户复购模型，从模型结构、样本构造到多目标融合公式；为新用户和新商品设计冷启动算法；设计基于 Swing 的 i2i 召回；上线 PID 流量调控系统，平衡不同用户和商品的流量，提升商品多样性和用户信任。',
		tags: ['推荐系统', '复购', '冷启动', 'i2i 召回'],
		en: {
			org: 'TikTok E-commerce Recommendation',
			place: 'San Jose',
			note: 'Developed the repurchase model end to end, from architecture and training samples to the score fusion formula; designed cold-start algorithms for new users and new products; built Swing-based item-to-item (i2i) retrieval; and launched a PID traffic control system that balances traffic across users and products to improve diversity and customer trust.',
			tags: ['Recommender systems', 'Repurchase', 'Cold start', 'i2i retrieval'],
		},
	},
	{
		period: '2022 — 2023',
		title: 'Machine Learning Engineer',
		org: 'TikTok 治理与体验（GNE）',
		place: '圣何塞',
		href: 'https://www.tiktok.com',
		note: '电商治理。图搜：用正品奢侈品图库和图像 embedding 检索相似商品，识别仿冒；多模态：用 ALBEF 校验商品图文是否一致，用类目预测模型纠正放错类目的商品。',
		tags: ['图搜', '多模态', '商品治理'],
		en: {
			org: 'TikTok Governance & Experience (GNE)',
			place: 'San Jose',
			note: 'E-commerce governance. Image search: matched listings against an image bank of authenticated luxury products with image embeddings to catch counterfeits. Multimodal: used ALBEF to check that product images match their descriptions, and a category prediction model to fix miscategorized products.',
			tags: ['Image search', 'Multimodal', 'Trust & safety'],
		},
	},
	{
		period: '2021 — 现在',
		title: '中士',
		org: '加州陆军国民警卫队（CANG）',
		note: '2021 年起在加州陆军国民警卫队服役，现为中士，和工程师的工作同时进行。',
		en: {
			period: '2021 — Present',
			title: 'Sergeant',
			org: 'California Army National Guard (CANG)',
			note: 'Serving in the California Army National Guard since 2021, alongside my engineering career; currently a Sergeant.',
		},
	},
	{
		period: '2021 — 2022',
		title: 'Machine Learning Engineer',
		org: 'Clobotics',
		place: '西雅图',
		note: '零售计算机视觉。通过微调、重排序和建库优化商品检索 embedding 模型；用 DBSCAN 聚类实时识别新品；把 Inception 和 embedding 模型集成起来，加快新客户接入；用 embedding 模型预筛和采样，大幅降低标注和训练成本。',
		tags: ['计算机视觉', 'Embedding'],
		en: {
			place: 'Seattle',
			note: 'Computer vision for retail. Improved the product retrieval embedding model through fine-tuning, re-ranking and gallery building; used DBSCAN clustering to spot new products in real time; ensembled Inception with the embedding model to speed up customer onboarding; and cut labeling and training costs with embedding-based pre-screening and sampling.',
			tags: ['Computer vision', 'Embedding'],
		},
	},
	{
		period: '2021',
		title: 'Machine Learning Engineer',
		org: 'Soter AI',
		place: '圣地亚哥',
		note: '无人机双机协同：用 YOLOv5 和 MobileNetV2 做实时目标检测，微调模型做无人机追踪和障碍物识别；用 OpenCV 做测距，替代昂贵的深度相机；用深度强化学习做路径规划。',
		tags: ['目标检测', '强化学习'],
		en: {
			place: 'San Diego',
			note: 'Two-drone cooperation: real-time object detection with YOLOv5 and MobileNetV2, fine-tuned for drone tracking and obstacle detection; OpenCV-based distance estimation in place of expensive depth cameras; and deep reinforcement learning for path planning.',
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
