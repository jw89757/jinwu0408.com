import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// 博客文章：src/content/blog/*.md
const blog = defineCollection({
	loader: glob({ base: './src/content/blog', pattern: '**/*.md' }),
	schema: z.object({
		title: z.string(),
		description: z.string(),
		pubDate: z.coerce.date(),
		updatedDate: z.coerce.date().optional(),
		tags: z.array(z.string()).default([]),
		// draft: true 的文章只在本地 npm run dev 时显示，不会发布
		draft: z.boolean().default(false),
	}),
});

// 项目：src/content/projects/*.md
const projects = defineCollection({
	loader: glob({ base: './src/content/projects', pattern: '**/*.md' }),
	schema: z.object({
		title: z.string(),
		summary: z.string(),
		year: z.string(),
		role: z.string().optional(),
		stack: z.array(z.string()).default([]),
		link: z.string().optional(),
		repo: z.string().optional(),
		cover: z.string().optional(), // 封面图，放在 public/covers/ 里
		art: z.enum(['chart', 'server', 'agents']).optional(), // 没有封面图时用的装饰图案
		featured: z.boolean().default(false), // 是否在首页展示
		order: z.number().default(100), // 越小越靠前
	}),
});

export const collections = { blog, projects };
