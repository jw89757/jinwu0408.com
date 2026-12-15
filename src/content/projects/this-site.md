---
title: 'jinwu0408.com'
summary: '这个网站本身。首页那朵会动的冰莲是一张图加一段 WebGL 着色器：开场从暗处绽放，之后冰羽摆动、光从花上扫过。'
year: '2026'
role: '个人项目'
stack: ['Astro', 'WebGL', 'Three.js', 'GitHub Pages']
link: 'https://jinwu0408.com'
repo: 'https://github.com/jw89757/jinwu0408.com'
featured: true
order: 10
cover: '/covers/site.webp'
summary_en: 'This website. The moving ice lotus on the homepage is one image plus a WebGL shader: it blooms out of the dark, then the fronds sway and light sweeps across the flower.'
role_en: 'Personal project'
---

一个放了好几年没用的域名，重新搭成了个人主页和博客。

- **内容**：Astro 静态站，文章和项目都是 Markdown 文件，构建出来是纯 HTML，托管在 GitHub Pages 上。
- **首页的冰莲**：先后试过 Three.js 实时建模的冰晶雪花、程序化生成的"冰莲雕塑"，还用 Blender 渲过一版，最后还是回到一张设计稿。把图拆成花瓣、冰羽和深度几层，用一个片元着色器让它动起来：开场绽放、花瓣呼吸、冰羽摆动、扫光和视差。
- **一点体会**：想要"和设计稿一模一样"的时候，最快的路往往是直接让设计稿本身动起来，而不是从零重建。
