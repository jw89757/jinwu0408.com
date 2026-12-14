# jinwu0408.com

个人主页 + 博客。用 [Astro](https://astro.build) 搭的纯静态网站，内容都是 Markdown。
现在是**占位样式**，先把内容定下来，风格之后整体再换。

## 在 Mac mini 上跑起来

需要 Node.js 22.12 或更新（没有的话：`brew install node`）。

```bash
cd ~/Desktop/Jin_Wu/jinwu0408.com
npm install      # 第一次运行需要
npm run dev      # 打开 http://localhost:4321 ，改文件会自动刷新
npm run build    # 生成最终网站到 dist/
```

## 要改的内容都在哪

搜 `【待填】` 就能找到所有需要补的地方。

| 内容 | 文件 |
| --- | --- |
| 名字、一句话简介、社交链接 | `src/consts.ts` |
| 首页（自我介绍、现在在做） | `src/pages/index.astro` |
| 关于页（背景、经历、联系方式） | `src/pages/about.astro` |
| 项目（一个项目一个文件） | `src/content/projects/*.md` |
| 博客文章（一篇一个文件） | `src/content/blog/*.md` |
| 样式（占位） | `src/styles/global.css` |

## 写一篇新文章

在 `src/content/blog/` 里新建一个 `.md` 文件，文件名就是网址（`my-post.md` → `/blog/my-post/`）：

```markdown
---
title: '标题'
description: '一句话摘要，会出现在列表和 RSS 里'
pubDate: 2026-12-20
tags: ['笔记']
draft: true   # 草稿只在本地 dev 时显示；要发布就删掉这行
---

正文……
```

## 网站结构

- `/` 首页：自我介绍、现在在做、精选项目、最近文章
- `/about/` 关于：背景、经历、工作之外、联系方式
- `/projects/` 项目列表
- `/blog/` 博客列表，`/blog/<文章名>/` 文章页
- `/rss.xml` RSS 订阅，`/sitemap-index.xml` 站点地图

## 发布

推送到 GitHub 的 main 分支后，GitHub Actions 会自动构建并发布到 GitHub Pages（`.github/workflows/deploy.yml`），
域名 jinwu0408.com 由 `public/CNAME` 指定，DNS 在 Squarespace Domains。

## 首页动画

`src/components/CrystalSky.astro`：六角冰晶绽开成雪花、再收回，循环播放，每一轮的雪花形状都不一样。
节奏在文件顶部的 `GROW_MS / HOLD_MS / SHRINK_MS / REST_MS` 里调。
