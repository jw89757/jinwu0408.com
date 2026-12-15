---
title: 'Mac mini 家庭服务器'
summary: '把家里的 Mac mini 当成小服务器：跑本地大模型、自建网盘，以及一些长期运行的自用小工具。'
year: '2025'
role: '个人项目'
stack: ['macOS', 'Docker', 'Ollama', 'Nextcloud', 'pm2']
featured: true
order: 20
art: 'server'
title_en: 'Mac mini home server'
summary_en: 'A Mac mini at home used as a small server: local LLMs, a self-hosted cloud drive, and a few long-running tools for myself.'
role_en: 'Personal project'
---

一台安静、省电、一直开着的机器，用来折腾那些不想放到云上的东西。

- **本地大模型**：用 Ollama 在本机跑开源模型，做一些不需要联网的小实验。
- **自建网盘**：用 Docker 跑 Nextcloud，自己的文件放在自己手里。
- **常驻小工具**：用 pm2 管理几个长期运行的脚本和服务。

之后打算把其中一些服务挂到 jinwu0408.com 的子域名下。
