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
