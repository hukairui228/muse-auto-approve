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
- 检查中英文审批提示和按钮文案，点击前重新确认状态。同一弹窗只选一个允许选项，不点击拒绝。
- 位于权限卡片容器内（含 "Needs approval" 或 "Allow … to …" 结构，如 "Allow Kiwi to upload this file using Browser?"）

## 如果 muse 改版

按钮文案变了 → 检查 `content.js` 中的中英文匹配规则；
换了域名 → 改 `manifest.json` 里 `content_scripts.matches`。

## 1.1.0 更新与验证

支持「仅本次允许」「本次允许」「始终允许」「总是允许」「永久允许」等中文按钮。点击提示遵循系统的减少动态效果设置。记录表示插件已发出点击，无法确认服务端是否批准。同一张卡片的正文不变时不会重复点击，重绘后相同正文有 4 秒冷却期。若新请求与上一条完全相同，可能需要手动处理。

已有安装请在 chrome://extensions 重新加载此扩展，再刷新 Muse 页面。开发环境已有 Playwright 和 Chrome 时，从仓库根目录运行 `node tests/approval.cjs` 测试模拟弹窗，无需登录 Muse。
