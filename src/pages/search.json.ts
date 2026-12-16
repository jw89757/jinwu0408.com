// ⌘K 搜索用的索引，构建时生成。草稿不会进来（getPosts 已经过滤）。
import { EDUCATION, EXPERIENCE, inLang } from '../consts';
import { localize, UI } from '../i18n';
import { getPosts, getProjects } from '../lib';

const plain = (md = '') =>
	md
		.replace(/<[^>]+>/g, ' ')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[`*#>|─│▼◄►]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

export async function GET() {
	const posts = await getPosts();
	const projects = await getProjects();
	const build = (lang: 'zh' | 'en') => {
		const t = UI[lang];
		const en = lang === 'en';
		const page = (path: string, title: string, desc: string, text = '') => ({ kind: t.searchPage, title, desc, url: localize(path, lang), text });
		const resume = [...inLang(EXPERIENCE, lang).map((e) => `${e.org} ${e.title} ${e.place ?? ''} ${e.note ?? ''} ${(e.tags ?? []).join(' ')}`), ...inLang(EDUCATION, lang).map((e) => `${e.org} ${e.title}`)].join(' ');
		return [
			page('/about/', t.nav.about, t.aboutBig, `${t.aboutSmall} ${resume}`),
			page('/projects/', t.nav.projects, t.projectsIntro),
			page('/trading/', t.nav.trading, t.tradingBody),
			page('/blog/', t.nav.blog, t.blogIntro),
			...posts.map(({ id, data: d, body }) => ({
				kind: t.searchPost,
				title: (en && d.title_en) || d.title,
				desc: (en && d.description_en) || d.description,
				url: `/blog/${id}/`,
				text: `${d.title} ${d.title_en ?? ''} ${d.description} ${d.description_en ?? ''} ${d.tags.join(' ')} ${plain(body)}`,
			})),
			...projects.map(({ data: d, body }) => ({
				kind: t.searchProject,
				title: (en && d.title_en) || d.title,
				desc: (en && d.summary_en) || d.summary,
				url: localize('/projects/', lang),
				text: `${d.title} ${d.title_en ?? ''} ${d.summary} ${d.summary_en ?? ''} ${d.stack.join(' ')} ${plain(body)}`,
			})),
		];
	};
	return new Response(JSON.stringify({ zh: build('zh'), en: build('en') }), { headers: { 'Content-Type': 'application/json' } });
}
