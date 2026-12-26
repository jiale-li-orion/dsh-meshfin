---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-26-meshfin-client-origin

[English](2026-12-26-meshfin-client-origin.md) | 中文

## 概述

RPC 用户消息可以声明客户端类别。可选的 client-origin 插件将本轮的显示建议记为上下文消息。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-12-26-meshfin-client-origin
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "9db60d2cb0b7abeceb00da50015ae249993ddb8c1cb01aaa278f14cf26a89301"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "ceac7997cc7c38c9910b5922c0406cc52a73a7bba6f5b91cd0fb09539e3e1ce9"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "56df026636dcbf52a6ea89d12edc151665c0a3df8b4b0e786f43b813c39bbb06"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "2af2c273407b32a6750d17dad3bd7afdc5129ac14560aee6a22963e6d2100c3e"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

clientDevice 字段可省略。旧消息未声明客户端类别时仍可回放，且不会添加设备建议。client-origin 为普通上下文文本补充来源，读取端无需解释新来源即可保留原文。事件类型和必填字段保持不变。

<a id="verification"></a>
## 验证

客户端来源和会话控制器的设备分类测试通过。持久化目录已列出用户消息来源的可选字段和新增的上下文来源。

<a id="dev-note"></a>
## 开发备注

无。
