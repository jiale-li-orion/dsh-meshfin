# Meshfin 任务收件箱

[English](README.md) | 中文

在 Meshfin Web 打开「设置 → 任务收件箱」。手动任务可以跨会话和宿主重启保留。项目名只作标签，创建工单不会授予仓库或 Shell 访问权限。

## 启动

构建完成后，在 Linux 或 WSL 的仓库根目录运行 `bash community/inbox.sh`。首次启动会在独立的 Web 配置中安装收件箱。默认主目录为 `~/.local/share/meshfin/inbox`，可通过 `MESHFIN_INBOX_HOME` 更改。按 Ctrl+C 停止前台宿主。社区套件安装器也包含收件箱。

## 验收任务

填写项目、标题、目标与验收条件。领取任务后提交结果草稿，验收通过才算完成。在待验收状态补充要求会退回处理，保留上次草稿。停止后不能继续操作。刷新列表可查看其他设备的改动，过期版本的更新会被拒绝。

## 存储与访问

经过认证的所有者通过 Connection Fetch 接口 `POST /api/meshfin/inbox` 操作。客户端发送 JSON 和 `X-Meshfin-Inbox: 1` 请求头。宿主确定操作人。每次写入都有唯一请求 ID，更新还必须携带上次读取的版本号。响应丢失时可以重试同一请求，用同一 ID 发送不同内容会失败。

宿主将任务和历史以明文存入 `$DSH_HOME/state/meshfin-inbox/<profile>/inbox.sqlite`。请勿在工单中填写凭据。收件箱不自动执行任务、不监听即时消息、不连接仓库、不向外发布，也不打开旧原型数据库。

## 开发

`core/` 中的领域逻辑来自 [采用 MIT 许可证的 SuperAgent 原型](https://github.com/deepseek-ai/dsh-superagent-prototype/tree/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/core)。在当前目录运行 `node import-core.mjs /path/to/dsh-superagent-prototype` 可从指定提交重新生成 JavaScript。SQLite 适配器、认证接口和 Web 页面由 Meshfin 提供。

运行 `node --test test/inbox.test.mjs` 检查存储和操作逻辑。构建 CLI 和 Web 并准备好 Playwright Chromium 后，运行 `node --test test/web.e2e.mjs`，测试会在临时主目录检查启动、匿名访问拒绝、重启、验收和窄屏布局。

在当前目录运行 `node test/upstream.mjs /path/to/dsh-superagent-prototype`，可使用上游原始测试验证移植的引擎和 Meshfin SQLite 适配器。
