# Meshfin 任务收件箱

[English](README.md) | 中文

在 Meshfin Web 打开「设置 → 任务收件箱」。手动任务可以跨会话和宿主重启保留。项目名用于匹配管理员配置的执行目标。创建工单不会启动进程。

## 启动

构建完成后，在 Linux 或 WSL 的仓库根目录运行 `bash community/inbox.sh`。首次启动会在独立的 Web 配置中安装收件箱。默认主目录为 `~/.local/share/meshfin/inbox`，可通过 `MESHFIN_INBOX_HOME` 更改。按 Ctrl+C 停止前台宿主。社区套件安装器也包含收件箱。

## 派给 Worker

运行 `bash community/inbox.sh --demo` 可在独立目录 `~/.local/share/meshfin/inbox-demo` 体验。新建任务时项目填写 `Demo`，点击「派给 Worker」，核对主机和模型后确认。演示使用真实的 Git 工作树和 DSH 会话，模拟模型只返回固定文本。通过 `MESHFIN_DEMO_HOME` 可另选演示目录。

真实任务使用普通启动命令。在 `$DSH_HOME/state/meshfin-inbox/web/workers.json` 写入受信的[目标列表](workers.example.json)并重启宿主。独立启动器默认使用 `~/.local/share/meshfin/inbox` 作为 `DSH_HOME`。每个目标有唯一的 `id`，项目名须精确匹配 `project`。同一项目可配置多个模型。宿主只接受列表内的目标 ID。请让配置仅对所有者可写。

执行端需安装 Git、flock、匹配版本的 Node 和 DSH，并在执行端提供模型需要的环境凭据。省略 `ssh` 表示本机，默认调用当前构建。远端填写 SSH 主机别名和远端 CLI 入口文件绝对路径；`sshConfig` 指本机 OpenSSH 配置，`node` 指远端 Node 路径。连接要求非交互认证和已核实的主机密钥。可选的 `patch` 是执行端受信 DSH 配置文件的绝对路径。它可加载代码。不要使用不受信的仓库、配置或服务器。

每张工单从目标仓库的 HEAD 新建分离的 Git 工作树，保留在 `workRoot/<ticket>/checkout`，对应的 DSH 主目录为同级的 `state`。工作树根目录必须在仓库外。后续要求复用同一工作树与会话，不能换到另一台主机或另一个仓库。默认执行时限为 900000 毫秒，可用 `timeoutMs` 修改。

Worker 使用 `workspace-write`，拒绝需要进一步审批的调用，没有共享 Git 元数据目录的额外写权限。工单内容和代码可能发给所选模型，工作树隔离不等于主机或网络隔离。仅在 CLI 正常退出并报告完成后才生成待验收草稿。验收不会合并、推送或删除工作树。停止、超时或重启后先核对实际工作树，尤其在 SSH 断开时。中断任务不会自动重放。

## 验收任务

填写项目、标题、目标与验收条件。领取任务后提交结果草稿，验收通过才算完成。在待验收状态补充要求会退回处理，保留上次草稿。停止后不能继续操作。刷新列表可查看其他设备的改动，过期版本的更新会被拒绝。

## 存储与访问

经过认证的所有者通过 Connection Fetch 接口 `POST /api/meshfin/inbox` 操作。客户端发送 JSON 和 `X-Meshfin-Inbox: 1` 请求头。宿主确定操作人。每次写入都有唯一请求 ID，更新还必须携带上次读取的版本号。响应丢失时可以重试同一请求，用同一 ID 发送不同内容会失败。

宿主将任务和历史以明文存入 `$DSH_HOME/state/meshfin-inbox/<profile>/inbox.sqlite`。请勿在工单中填写凭据。收件箱不监听即时消息，也不打开旧原型数据库。未配置执行目标时只能手动处理。

## 开发

`core/` 中的领域逻辑来自 [采用 MIT 许可证的 SuperAgent 原型](https://github.com/deepseek-ai/dsh-superagent-prototype/tree/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/core)。在当前目录运行 `node import-core.mjs /path/to/dsh-superagent-prototype` 可从指定提交重新生成 JavaScript。SQLite 适配器、认证接口和 Web 页面由 Meshfin 提供。

运行 `node --test test/*.test.mjs` 检查存储和操作逻辑。构建 CLI 和 Web 并准备好 Playwright Chromium 后，运行 `node --test test/web.e2e.mjs`，测试会在临时主目录检查启动、匿名访问拒绝、重启、验收和窄屏布局。

在当前目录运行 `node test/upstream.mjs /path/to/dsh-superagent-prototype`，可使用上游原始测试验证移植的引擎和 Meshfin SQLite 适配器。
