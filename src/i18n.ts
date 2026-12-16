// 中英双语：默认英文，在根路径（/about/）；中文在 /zh/ 下（/zh/about/）。
// 页面上的固定文字都在这里，两种语言一一对应。

export type Lang = 'zh' | 'en';

/** 把站内路径换成对应语言的版本：localize('/about/', 'zh') → '/zh/about/' */
export function localize(path: string, lang: Lang) {
	const bare = path.replace(/^\/zh(?=\/|$)/, '') || '/';
	return lang === 'zh' ? (bare === '/' ? '/zh/' : `/zh${bare}`) : bare;
}

/** 当前路径是哪种语言 */
export function langOf(path: string): Lang {
	return /^\/zh(\/|$)/.test(path) ? 'zh' : 'en';
}

export const UI = {
	zh: {
		htmlLang: 'zh-CN',
		description: 'Jin Wu 的个人主页：机器学习工程师、交易者。记录工作和项目，也分享股票交易的思路和复盘。',
		nav: { home: '首页', about: '关于', projects: '项目', trading: '交易', blog: '博客' },
		switchLabel: 'EN',
		switchTitle: 'Switch to English',
		// 首页
		aboutBig: '机器学习工程师，也是交易者。做了多年大规模推荐系统，现在在 Hinge 做约会推荐，之前在 TikTok 做电商推荐。',
		aboutSmall: '工作之外，我长期在做美股交易，喜欢用代码和 AI 搭自己的研究工具。这里记录我的工作和项目，也分享交易的思路和复盘。',
		focus: ['推荐系统与机器学习', '美股交易与复盘', 'AI Agent 与工具'],
		moreAbout: '更多关于我',
		allProjects: '全部项目',
		tradingTitle: '交易笔记',
		tradingBody: '美股交易的思路、每笔交易的复盘，以及我用代码和 AI 搭的研究工具。写下来，是为了逼自己想清楚为什么买、为什么卖、错在哪里。',
		tradingSoon: '第一篇交易笔记正在写，敬请期待。',
		tradingGo: '进入交易栏目',
		notAdvice: '个人记录，不构成投资建议。',
		allPosts: '全部文章',
		viewWork: 'View Work',
		aboutMe: 'About Me',
		// 其他页
		projectsIntro: '工作和业余做过的一些东西。',
		code: '代码',
		noPosts: '还没有文章。',
		draft: '草稿',
		postsInChinese: '',
		blogIntro: '一个公开的笔记本。不一定写得完整，但都是真实在想、在做的事。',
		tradingPageTitle: '交易',
		tradingIntro: '除了工作，我也长期在做美股交易。这里记录我的交易思路、复盘，以及我用代码和 AI 搭的研究工具。写下来主要是为了逼自己想清楚：为什么买、为什么卖、错在哪里。',
		tradingDisclaimer: '以下内容只是个人记录和分享，不构成任何投资建议。市场有风险，每个人的情况都不一样，请自己判断。',
		notes: '笔记',
		tradingFirst: '第一篇正在写。',
		experience: '经历',
		education: '教育',
		updated: '更新于',
		backToPosts: '← 所有文章',
		search: '搜索',
		searchHint: '搜索文章、项目、经历…',
		searchNone: '没有找到',
		searchError: '搜索加载失败，请刷新重试',
		searchPage: '页面',
		searchPost: '文章',
		searchProject: '项目',
		theme: '切换深色 / 浅色',
		supportText: '如果这些内容对你有用，可以请我喝杯咖啡。',
		supportButton: '请我喝咖啡',
		supportPreview: '预览：还没设置链接，线上不显示',
	},
	en: {
		htmlLang: 'en',
		description: 'Jin Wu, machine learning engineer and trader. Notes on work and projects, plus ideas and reviews from stock trading.',
		nav: { home: 'Home', about: 'About', projects: 'Projects', trading: 'Trading', blog: 'Blog' },
		switchLabel: '中文',
		switchTitle: '切换到中文',
		aboutBig: 'Machine learning engineer and trader. I build large-scale recommender systems: dating recommendations at Hinge today, e-commerce recommendations at TikTok before that.',
		aboutSmall: 'Outside of work I trade US stocks and build my own research tools with code and AI. This site is where I keep notes on my work and projects, and share my trading ideas and post-mortems.',
		focus: ['Recommender systems & ML', 'US stock trading & reviews', 'AI agents & tools'],
		moreAbout: 'More about me',
		allProjects: 'All projects',
		tradingTitle: 'Trading notes',
		tradingBody: 'How I think about US stock trades, a review of each one, and the research tools I build with code and AI. Writing it down forces me to be clear about why I bought, why I sold, and where I was wrong.',
		tradingSoon: 'The first trading note is being written. Stay tuned.',
		tradingGo: 'Go to Trading',
		notAdvice: 'Personal notes, not investment advice.',
		allPosts: 'All posts',
		viewWork: 'View Work',
		aboutMe: 'About Me',
		projectsIntro: 'Things I have built, at work and on the side.',
		code: 'Code',
		noPosts: 'No posts yet.',
		draft: 'Draft',
		postsInChinese: 'Posts are currently written in Chinese.',
		blogIntro: 'A public notebook. Not always polished, but always about things I am actually thinking about or working on.',
		tradingPageTitle: 'Trading',
		tradingIntro: 'Besides my day job, I have been trading US stocks for years. Here I write down my trade ideas, reviews, and the research tools I build with code and AI. Mostly it is a way to force myself to think clearly: why buy, why sell, and what I got wrong.',
		tradingDisclaimer: 'Everything here is a personal record, not investment advice. Markets carry risk and everyone’s situation is different, so please make your own decisions.',
		notes: 'Notes',
		tradingFirst: 'The first note is in progress.',
		experience: 'Experience',
		education: 'Education',
		updated: 'updated',
		backToPosts: '← All posts',
		search: 'Search',
		searchHint: 'Search posts, projects, experience…',
		searchNone: 'No results',
		searchError: 'Search failed to load. Please refresh.',
		searchPage: 'Page',
		searchPost: 'Post',
		searchProject: 'Project',
		theme: 'Toggle dark / light',
		supportText: 'If you found this useful, you can buy me a coffee.',
		supportButton: 'Buy me a coffee',
		supportPreview: 'Preview: no link set, hidden on the live site',
	},
} as const;

export function formatDate(date: Date, lang: Lang = 'zh') {
	return date.toLocaleDateString(lang === 'en' ? 'en-US' : 'zh-CN', { year: 'numeric', month: lang === 'en' ? 'short' : 'long', day: 'numeric' });
}
