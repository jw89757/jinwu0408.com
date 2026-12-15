import { type CollectionEntry, getCollection } from 'astro:content';
import type { Lang } from './i18n';

export async function getPosts() {
	const posts = await getCollection('blog', ({ data }) => import.meta.env.DEV || !data.draft);
	return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

export async function getProjects() {
	const projects = await getCollection('projects');
	return projects.sort((a, b) => a.data.order - b.data.order);
}

export { formatDate } from './i18n';

/** 英文版用项目里的 *_en 字段（没写就沿用中文） */
export function inLangProject(p: CollectionEntry<'projects'>, lang: Lang): CollectionEntry<'projects'> {
	if (lang === 'zh') return p;
	const d = p.data;
	return { ...p, data: { ...d, title: d.title_en ?? d.title, summary: d.summary_en ?? d.summary, year: d.year_en ?? d.year, role: d.role_en ?? d.role } };
}
