# Muse Auto-Approve

自动点击 muse.ai 上 Kiwi 的权限批准弹窗（"Allow once" / "Always allow this site"），零操作放行。

## 安装（30 秒）

1. 打开 `chrome://extensions`
2. 右上角开启「开发者模式」
3. 点「加载已解压的扩展程序」，选中本文件夹（`muse-auto-approve/`）

## 用法

- 默认模式 **Always allow this site**：弹窗一出自动点"永久允许"，之后同站点操作不再问
- 点扩展图标可切换模式：
  - **Allow once** — 每次只批单次（保留审批记录）
  - **暂停** — 停止自动点击
- 图标角标 = 累计自动批准次数，popup 里有最近 10 条记录，可一键清零

## 防误点机制

按钮必须同时满足才会被点击：
- 文字精确匹配 `Allow` / `Allow once` / `Always allow this site`（不碰 Deny）
- 位于权限卡片容器内（含 "Needs approval" 或 "Allow … to …" 结构，如 "Allow Kiwi to upload this file using Browser?"）

## 如果 muse 改版

按钮文案变了 → 改 `content.js` 里 `collectAllowButtons()` 的三个正则；
换了域名 → 改 `manifest.json` 里 `content_scripts.matches`。
