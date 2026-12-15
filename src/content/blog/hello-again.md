---
title: '重新拿回 jinwu0408.com'
description: '一个放了好几年没用的域名，和一个从零开始的个人网站。'
title_en: 'Reclaiming jinwu0408.com'
description_en: 'A domain that sat unused for years, and a personal site built from scratch.'
pubDate: 2026-12-14
tags: ['建站', '笔记']
draft: false
---


## 一个快被忘掉的域名

jinwu0408.com 是我很早以前注册的。上面放过一个个人网站，好像还试过开 Shopify 小店，再后来就没人管了。Google Domains 停业时它被迁到了 Squarespace，每年照常自动续费，而网站本身已经打不开很久了。

## 为什么现在重新弄

想有一个自己能完全掌控的地方，不依附于任何平台；也想把做过的东西整理一下，逼自己多写一点。

## 这次怎么搭的

- **框架**：[Astro](https://astro.build)。内容都是 Markdown 文件，构建出来是纯静态 HTML，不需要服务器和数据库。
- **托管**：GitHub Pages，免费。推送到 main 分支，GitHub Actions 自动构建和部署。
- **域名**：还在 Squarespace，DNS 指到了 GitHub Pages。中间还遇到一个小插曲：域名被我早年一个已经登不进去的旧 GitHub 账号"占着"，最后通过在新账号上验证域名所有权解决了。
- **首页**：那朵会动的冰莲来来回回改了好多版，单独写在[项目页](/projects/)里。
- **以后**：家里的 Mac mini 可能会在子域名下跑一些自己用的服务。

## 关于这个博客

我打算把它当成一个公开的笔记本，而不是一本杂志：不追求每篇都写得完整漂亮，记下真实在做、在想的东西就好。

大概会写这几类：机器学习工程里的实际问题、AI Agent 和 AI 编程工具的使用记录、家庭服务器的折腾笔记，以及偶尔的设计和前端小实验。
