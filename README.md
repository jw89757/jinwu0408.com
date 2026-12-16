# jinwu0408.com

个人主页 + 博客，线上地址 <https://jinwu0408.com>。用 [Astro](https://astro.build) 搭的纯静态网站，中英双语，默认英文。

## 在 Mac mini 上跑起来

需要 Node.js 22.12 或更新（没有的话：`brew install node`）。

```bash
cd ~/Desktop/Jin_Wu/jinwu0408.com
git pull         # 先拿到最新代码
npm install      # 第一次运行，或依赖有变化时需要
npm run dev      # 打开 http://localhost:4321 ，改文件会自动刷新
npm run build    # 生成最终网站到 dist/
```

## 要改的内容都在哪

| 内容 | 文件 |
| --- | --- |
| 社交链接、经历、教育（中英文） | `src/consts.ts` |
| 页面上的固定文字：导航、首页简介、交易栏目介绍等（中英文） | `src/i18n.ts` |
| 关于页正文（中英文各一段） | `src/views/About.astro` |
| 首页第一屏（名字、身份、按钮） | `src/components/BloomHero.astro` |
| 首页其余版块的布局 | `src/views/Home.astro` |
| 项目（一个项目一个文件） | `src/content/projects/*.md` |
| 博客和交易文章（一篇一个文件） | `src/content/blog/*.md` |
| 全站样式 | `src/styles/global.css` |

`src/consts.ts` 里链接留空字符串，页面上就不会显示。

## 写一篇新文章

在 `src/content/blog/` 里新建一个 `.md` 文件，文件名就是网址（`my-post.md` → `/blog/my-post/`）：

```markdown
---
title: '标题'
description: '一句话摘要，会出现在列表和 RSS 里'
title_en: 'English title'               # 可选，英文页面的列表里用，不写就显示中文
description_en: 'One-line summary'      # 可选，同上
pubDate: 2026-12-20
tags: ['笔记']
draft: true   # 草稿只在本地 dev 时显示；要发布就删掉这行
---

正文……
```

- 带 `交易` 标签的文章会出现在交易栏目（`/trading/`）和首页的交易版块。
- 正文目前只有中文，英文页面只翻译标题和摘要。

## 加一个项目

在 `src/content/projects/` 里新建一个 `.md` 文件，可以照着现有的改。常用字段：

- `featured: true`：可以上首页，首页最多显示 3 个。
- `order`：数字越小越靠前。
- `cover`：封面图路径，图片放在 `public/covers/`。没有封面就用 `art` 选一个图案：`chart`、`server` 或 `agents`。
- `title_en`、`summary_en`、`year_en`、`role_en`：英文版文字，不写就显示中文。

完整字段见 `src/content.config.ts`。

## 网站结构

| 页面 | 英文 | 中文 |
| --- | --- | --- |
| 首页 | `/` | `/zh/` |
| 关于 | `/about/` | `/zh/about/` |
| 项目 | `/projects/` | `/zh/projects/` |
| 交易 | `/trading/` | `/zh/trading/` |
| 博客列表 | `/blog/` | `/zh/blog/` |

- 文章页两种语言共用：`/blog/<文章名>/`。
- `/rss.xml` 是 RSS 订阅，`/sitemap-index.xml` 是站点地图。
- 旧的 `/en/` 链接会跳到对应的英文页面，规则在 `astro.config.mjs`。
- `/lab/` 是早期 3D 设计的测试页，没有入口链接。

两种语言的页面共用 `src/views/` 里的模板，`src/pages/` 里的文件只负责指定语言。

## 发布

推送到 GitHub 的 main 分支后，GitHub Actions 会自动构建并发布到 GitHub Pages（`.github/workflows/deploy.yml`），
域名 jinwu0408.com 由 `public/CNAME` 指定，DNS 在 Squarespace Domains。

## 首页动画

首页的冰莲是一张设计稿（`public/hero/`）加一段 WebGL2 着色器（`src/scripts/bloom/living.ts`）：
开场绽放，之后冰羽摆动、光从花上扫过，并随鼠标和滚动产生视差。

浏览器不支持 WebGL2，或系统开了"减弱动态效果"时，会显示静态图。

早期的雪花版本（`CrystalSky.astro`、`SnowflakeHero.astro`、`src/scripts/snowflake/`）还留在代码里，但已经没有页面使用。
