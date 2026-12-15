// 全站共用的信息都在这里改。标了【待填】的是需要你补的内容。

export const SITE = {
	title: 'Jin Wu',
	description: 'Jin Wu 的个人主页：机器学习工程师。记录工作和项目，也分享股票交易的思路和复盘。',
	lang: 'zh-CN',
};

export const NAV = [
	{ href: '/', label: '首页' },
	{ href: '/about/', label: '关于' },
	{ href: '/projects/', label: '项目' },
	{ href: '/trading/', label: '交易' },
	{ href: '/blog/', label: '博客' },
];

// 不想放的链接留空字符串即可，页面上会自动隐藏。
export const LINKS = [
	{ label: 'GitHub', href: 'https://github.com/jw89757' },
	{ label: 'LinkedIn', href: 'https://www.linkedin.com/in/jin0408/' },
	{ label: 'X / Twitter', href: '' },
	{ label: 'Email', href: '' }, // 例如 mailto:hi@jinwu0408.com
	{ label: 'RSS', href: '/rss.xml' },
];

// 经历：从新到旧。首页「经历」时间线和关于页都从这里读。
export const EXPERIENCE: { period: string; title: string; org: string; place?: string; href?: string; note?: string; tags?: string[] }[] = [
	{
		period: '2025 — 现在',
		title: 'Senior Machine Learning Engineer',
		org: 'Hinge',
		place: '纽约',
		href: 'https://hinge.co',
		note: '约会推荐算法。设计了基于图的「Doppelgänger」召回算法，让新用户的匹配覆盖率提升 18.2%；搭建多模态用户画像模型，作为下游召回和排序的 embedding。',
		tags: ['推荐系统', '图召回', '多模态'],
	},
	{
		period: '2022 — 2025',
		title: 'Machine Learning Engineer',
		org: 'TikTok',
		place: '圣何塞',
		href: 'https://www.tiktok.com',
		note: '电商推荐算法：负责用户复购模型（复购率 +3.3%）、新用户和新商品的冷启动算法（平台日销率 +31.3%）、Swing 物品召回。更早在电商治理方向，用图像 embedding 识别仿冒商品，用多模态模型校验商品图文一致性。',
		tags: ['推荐系统', '冷启动', '多模态', 'XGBoost'],
	},
	{
		period: '2021 — 2022',
		title: 'Machine Learning Engineer',
		org: 'Clobotics',
		place: '西雅图',
		note: '零售计算机视觉。商品检索 embedding 模型准确率 +8%，用聚类实时识别新品，用模型预筛把标注成本降低 60% 以上。',
		tags: ['计算机视觉', 'Embedding'],
	},
	{
		period: '2021',
		title: 'Machine Learning Engineer',
		org: 'Soter AI',
		place: '圣地亚哥',
		note: '无人机双机协同：YOLOv5 实时目标检测，用 OpenCV 做测距替代昂贵的深度相机，用强化学习做路径规划。',
		tags: ['目标检测', '强化学习'],
	},
];

export const EDUCATION = [
	{ period: '2021', title: '硕士 · 机器学习与数据科学', org: 'UC San Diego' },
	{ period: '2020', title: '本科 · 电子工程（辅修商科）', org: 'UC San Diego' },
];
