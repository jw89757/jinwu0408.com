// @ts-check
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

export default defineConfig({
	site: 'https://jinwu0408.com',
	integrations: [sitemap()],
	// 英文版曾经短暂放在 /en/ 下，旧链接跳回根路径
	redirects: {
		'/en': '/',
		'/en/about': '/about/',
		'/en/projects': '/projects/',
		'/en/trading': '/trading/',
		'/en/blog': '/blog/',
	},
});
