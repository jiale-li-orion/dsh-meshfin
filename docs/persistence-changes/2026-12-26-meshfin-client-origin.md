---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-26-meshfin-client-origin

English | [中文](2026-12-26-meshfin-client-origin.zh.md)

## Summary

RPC user messages may declare a client class. The optional client-origin plugin records display guidance for the turn as a context message.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

The clientDevice field is optional. Earlier messages without a class still replay without device guidance. The client-origin source adds attribution to ordinary context text, which readers can retain without interpreting the new source. No event type or required field changes.

<a id="verification"></a>
## Verification

The client-origin and Session Controller device tests passed. The persistence catalog describes the optional user source field and the additional context source.

<a id="dev-note"></a>
## Dev Note

None.
