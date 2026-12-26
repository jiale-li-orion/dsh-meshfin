# Meshfin 任务收件箱

[English](README.md) | 中文

在 Meshfin Web 打开「设置 → 任务收件箱」。手动任务可以跨会话和宿主重启保留。项目名用于匹配管理员配置的执行目标。创建工单不会启动进程。

## 启动

构建完成后，在 Linux 或 WSL 的仓库根目录运行 `bash community/inbox.sh`。首次启动会在独立的 Web 配置中安装收件箱。默认主目录为 `~/.local/share/meshfin/inbox`，可通过 `MESHFIN_INBOX_HOME` 更改。按 Ctrl+C 停止前台宿主。社区套件安装器也包含收件箱。

## 等我处理

打开「等我处理」可集中查看待决策、执行失败、执行期间收到新要求而作废的结果和待验收草稿。列表按上述顺序排列，同类任务最近更新的排在前面。问题和草稿只预览首行，打开任务查看原文。搜索也匹配预览内容。

有 Worker 在运行时，保持收件箱列表或对应详情页可见即可自动更新。页面转到后台时暂停，返回时刷新。编辑中的表单不会自动刷新。

## 接入外部请求

在 `$DSH_HOME/state/meshfin-inbox/web/sources.json` 中按[来源示例](sources.example.json)填写要启用的规则，删除不用的来源，重启宿主后生效。独立启动器的默认目录为 `~/.local/share/meshfin/inbox/state/meshfin-inbox/web/`。项目由规则指定，发送人名单不可为空，不接受通配符。先用测试项目，确认收到的消息和项目匹配后，再配置执行目标。外部消息只能创建或补充任务，不能启动 Worker、验收或对外回复。

### 飞书与 QQ

从本仓库运行 `bash community/inbox.sh --im`，首次使用会在当前 Web 配置中安装上游实验性 IM 插件包，之后保留。打开「机器人」配置飞书或 QQ 的账号与准入规则。配置来源时使用机器人 ID（含 `lark:` 或 `qq:` 前缀）、平台会话 ID 和发送人的平台 ID。只允许明确指定的人和会话。收件箱沿用上游已准入的消息，无法接到被上游拒绝的消息。若只需要收件，请关闭该机器人的其他自动分发和回复功能，避免由其他插件处理普通消息。

私聊发送 `/ticket 核对上次实验的失败原因`，群聊需先提及机器人。每条独立指令创建一个工单。引用原指令或其后续消息，再发送带 `/ticket` 的补充内容，会更新同一工单。原生子话题按根消息归属。无法确定原工单的引用会被忽略。普通消息继续交由其他监听器处理。

### GitHub

每条规则需要仓库的数字 ID、完整名称及获准用户的数字 ID 字符串。为该仓库生成独立的随机密钥，将同一值设置到 GitHub Webhook 和来源配置旁的 `github-<仓库数字ID>.secret`。文件仅限所有者读取，密钥至少 32 字节。不要将密钥放进仓库、任务或 URL。

启动器仅监听回环地址。通过受控的 HTTPS 反向代理只转发 `POST /meshfin/hooks/github/<仓库数字ID>`，保留原始请求体、`X-Hub-Signature-256` 和 `X-GitHub-Event`。不要公开管理界面或整个端口。选择 JSON 格式，订阅 Issues 和 Issue comments。签名校验遵循 [GitHub 文档](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)。收件箱接受不超过 1 MiB 的请求，工单正文不超过 16000 个字符。

新建 Issue 时标题以 `/ticket ` 开头，或在 Issue 中新发以该前缀开头的评论。首次匹配会建单，后续匹配归入同一 Issue。忽略 PR、编辑、机器人、未授权作者和已结束工单的新要求。重复投递按平台对象 ID 去重。签名不符返回 401，忽略返回 204，接收或重复返回 200。

### 核对来源

刷新列表查看平台标记。GitHub 工单还显示仓库名称。外部要求仍需所有者审查。执行期间出现补充时，旧结果只作参考；待验收期间收到补充则退回处理，要求重新提交草稿。禁用来源不会清除已经写入的工单。

## 派给 Worker

运行 `bash community/inbox.sh --demo` 可在独立目录 `~/.local/share/meshfin/inbox-demo` 体验。新建任务时项目填写 `Demo`，点击「派给 Worker」，核对主机和模型后确认。演示使用真实的 Git 工作树和 DSH 会话，模拟模型只返回固定文本。通过 `MESHFIN_DEMO_HOME` 可另选演示目录。

真实任务使用普通启动命令。在 `$DSH_HOME/state/meshfin-inbox/web/workers.json` 写入受信的[目标列表](workers.example.json)并重启宿主。独立启动器默认使用 `~/.local/share/meshfin/inbox` 作为 `DSH_HOME`。每个目标有唯一的 `id`，项目名须精确匹配 `project`。同一项目可配置多个模型。宿主只接受列表内的目标 ID。请让配置仅对所有者可写。

执行端需安装 Git、flock、匹配版本的 Node 和 DSH，并在执行端提供模型需要的环境凭据。省略 `ssh` 表示本机，默认调用当前构建。远端填写 SSH 主机别名和远端 CLI 入口文件绝对路径；`sshConfig` 指本机 OpenSSH 配置，`node` 指远端 Node 路径。连接要求非交互认证和已核实的主机密钥。可选的 `patch` 是执行端受信 DSH 配置文件的绝对路径。它可加载代码。不要使用不受信的仓库、配置或服务器。

每张工单从目标仓库的 HEAD 新建分离的 Git 工作树，保留在 `workRoot/<ticket>/checkout`，对应的 DSH 主目录为同级的 `state`。工作树根目录必须在仓库外。后续要求复用同一工作树与会话，不能换到另一台主机或另一个仓库。默认执行时限为 900000 毫秒，可用 `timeoutMs` 修改。

Worker 使用 `workspace-write`，拒绝需要进一步审批的调用，没有共享 Git 元数据目录的额外写权限。工单内容和代码可能发给所选模型，工作树隔离不等于主机或网络隔离。仅在 CLI 正常退出并报告完成后才生成待验收草稿。验收不会合并、推送或删除工作树。停止、超时或重启后先核对实际工作树，尤其在 SSH 断开时。中断任务不会自动重放。

## 任务记忆和独立复核

展开「任务记忆」固定约束。修改约束会让待验收的草稿退回处理。再次派单时可选「新开会话」，沿用工作树、原始目标、当前约束、历次决策、补充要求和上次报告。展开「任务记忆」可按顺序核对全部补充要求。Worker 提交草稿后续跑时，只接收后续新增的补充要求。独立复核会话每次都收到全部补充要求和本轮报告，不附上轮复核结论。

在执行目标中加入 `"reviewer": {"provider": "deepseek-official", "model": "deepseek-flash"}` 可开启独立复核。复核使用单独的只读会话，会产生额外模型用量，与执行共用时限。新演示目录使用固定模拟回复，已有配置保持原样。

Worker 以 `NEEDS_DECISION:` 开头提出问题、复核要求修改或无法确认结果时，任务会等待所有者决策。记录决策后可再次派单。复核通过还要求 `git diff --check` 对起始提交以来的已跟踪改动检查通过。此检查不覆盖未跟踪文件或功能正确性。待验收草稿仍由所有者确认。

复核前后会比较当前提交、Git 状态、暂存区对象和已修改或未跟踪文件的元数据。若检测到变化，需要所有者重新核对。此检查不覆盖忽略的文件、复核结束后的修改，也不锁定工作树。

## 验收任务

填写项目、标题、目标与验收条件。领取任务后提交结果草稿，验收通过才算完成。在待验收状态补充要求会退回处理，保留上次草稿。停止后不能继续操作。刷新列表可查看其他设备的改动，过期版本的更新会被拒绝。

## 存储与访问

经过认证的所有者通过 Connection Fetch 接口 `POST /api/meshfin/inbox` 操作。客户端发送 JSON 和 `X-Meshfin-Inbox: 1` 请求头。宿主确定操作人。每次写入都有唯一请求 ID，更新还必须携带上次读取的版本号。响应丢失时可以重试同一请求，用同一 ID 发送不同内容会失败。

宿主将任务和历史以明文存入 `$DSH_HOME/state/meshfin-inbox/<profile>/inbox.sqlite`。请勿在工单中填写凭据。收件箱默认关闭所有外部来源，不打开旧原型数据库。未配置执行目标时只能手动处理。

## 开发

`core/` 中的领域逻辑来自 [采用 MIT 许可证的 SuperAgent 原型](https://github.com/deepseek-ai/dsh-superagent-prototype/tree/8c32a9dc5d72c033816c6a8110b37f40cf94fba4/src/core)。在当前目录运行 `node import-core.mjs /path/to/dsh-superagent-prototype` 可从指定提交重新生成 JavaScript。SQLite 适配器、认证接口和 Web 页面由 Meshfin 提供。

运行 `node --test test/*.test.mjs` 检查存储和操作逻辑。构建 CLI 和 Web 并准备好 Playwright Chromium 后，运行 `node --test test/web.e2e.mjs`，测试会在临时主目录检查启动、匿名访问拒绝、重启、验收和窄屏布局。

在当前目录运行 `node test/upstream.mjs /path/to/dsh-superagent-prototype`，可使用上游原始测试验证移植的引擎和 Meshfin SQLite 适配器。
