window.__ModuleLoader__.load({
  id: '@muwinds/dsh-meshfin-inbox',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React
    const labels = {
      zh: {
        focus: '等我处理', changed: '要求已变', clear: '暂时没有需要你处理的任务',
        updates: count => count + ' 条补充', report: '结果草稿', history: '任务历史', more: '展开全文', manage: '任务操作',
        memory: '固定约束', brief: '任务记忆', decision: '待决策', answer: '记录决策', question: '需要你的决策',
        revise: '需要修改', pass: '复核通过', verify: '独立复核', reviewFailed: '复核未完成，请核对证据后决定下一步。',
        checkoutChanged: '复核期间工作树发生变化，请重新检查。', noReview: '未启用独立复核',
        reviewer: '复核模型', readOnly: '独立只读会话 · 另计模型用量', fresh: '新开会话，保留工作树和任务记忆',
        constraints: '记录每轮都要遵守的约束', updateMemory: '保存后将替换当前固定约束，旧版本保留在历史中。',
        disabledIm: '已配置消息来源，但 IM 服务未加载。请先启用 IM 插件。',
        superseded: '已收到新要求 · 本次结果仅供参考', lark: '飞书', qq: 'QQ', github: 'GitHub',
        external: '派单前请核对外部请求。',
        run: '派给 Worker', start: '确认执行', target: '执行主机和模型', active: 'Worker 正在执行',
        caution: '任务说明会发送给所选模型，允许修改工作树。请先核对项目。',
        failed: '执行未完成', binding: '此任务已绑定其他工作树，请选择原主机和仓库。', busy: '已有 Worker 正在执行。',
        interrupted: '执行被中断，请核对工作树再重试。', preparation: '无法准备独立工作树，请检查仓库与目录权限。',
        incomplete: '未收到有效的完成结果，请检查模型、凭据及会话。', timeout: '执行超时，请检查工作树。',
        transport: '无法连接执行环境或连接已中断。', protocol: 'Worker 返回了无效响应。',
        oversize: '结果超长，请要求 Worker 精简报告。', execution: '执行失败，请检查运行环境。', input: '任务输入失败。',
        changes: '文件变化',
        localHost: '本机', resume: '继续执行', retryRun: '重试执行',
        inbox: '任务收件箱', add: '新建任务', project: '项目', title: '任务标题', create: '创建任务', append: '补充要求',
        claim: '领取任务', draft: '提交结果草稿', approve: '验收完成', stop: '停止任务', stopConfirm: '确认停止',
        pending: '待领取', running: '处理中', review: '待验收', completed: '已完成', stopped: '已停止',
        all: '全部', refresh: '刷新', back: '返回列表', empty: '暂无任务', details: '目标与验收条件',
        result: '记录结果和验证证据', note: '补充要求会将待验收的任务退回处理。',
        unavailable: '操作失败，请刷新后重试。', stale: '任务已更新，请返回列表刷新后核对。', invalid: '请填写所有必填内容。',
        denied: '需要工作台所有者权限。', waiting: '正在读取…', retry: '重试', search: '搜索项目或标题', cancel: '取消',
      },
      en: {
        focus: 'Needs me', changed: 'Requirements changed', clear: 'Nothing needs your attention right now',
        updates: count => count === 1 ? '1 update' : count + ' updates', report: 'Draft result', history: 'Task history', more: 'Show full text', manage: 'Task controls',
        memory: 'Pin constraints', brief: 'Task memory', decision: 'Decision needed', answer: 'Record decision', question: 'Decision requested',
        revise: 'Changes requested', pass: 'Review passed', verify: 'Independent review', reviewFailed: 'Review unavailable. Check evidence before proceeding.',
        checkoutChanged: 'Checkout changed during review. Check the changes again.', noReview: 'Independent review off',
        reviewer: 'Reviewer', readOnly: 'Separate read-only session · Additional model usage', fresh: 'New session with the same checkout and task memory',
        constraints: 'Constraints for every run', updateMemory: 'Saving replaces the current constraints. Prior versions stay in the history.',
        disabledIm: 'IM sources are configured but the IM service is not loaded. Enable the IM bundle.',
        superseded: 'New instructions arrived · Previous result', lark: 'Feishu', qq: 'QQ', github: 'GitHub',
        external: 'Review this external request before dispatch.',
        run: 'Assign worker', start: 'Start run', target: 'Execution host and model', active: 'Worker running',
        caution: 'Instructions go to the selected model. Check the project before allowing worktree edits.',
        failed: 'Run incomplete', binding: 'Select the original repository and host to reuse this worktree.', busy: 'A worker is already running.',
        interrupted: 'Interrupted. Inspect the worktree before retrying.', preparation: 'Check the repository and worktree permissions.',
        incomplete: 'No confirmed result. Check the model, credentials and session.', timeout: 'Timed out. Inspect the worktree.',
        transport: 'Host unreachable or connection lost.', protocol: 'Unexpected worker response.',
        oversize: 'Report too long. Ask for a shorter result.', execution: 'Check the execution environment.', input: 'Task input failed.',
        changes: 'File changes',
        localHost: 'Local', resume: 'Resume worker', retryRun: 'Retry run',
        inbox: 'Task inbox', add: 'New task', project: 'Project', title: 'Task title', create: 'Create task', append: 'Add instructions',
        claim: 'Claim task', draft: 'Submit draft', approve: 'Accept result', stop: 'Stop task', stopConfirm: 'Confirm stop',
        pending: 'Pending', running: 'In progress', review: 'In review', completed: 'Completed', stopped: 'Stopped',
        all: 'All', refresh: 'Refresh', back: 'Back to tasks', empty: 'No tasks', details: 'Goal and acceptance criteria',
        result: 'Record the result and verification evidence', note: 'Adding instructions returns this draft to work.',
        unavailable: 'Request failed. Refresh and try again.',
        stale: 'Task changed. Refresh the list and review it again.', invalid: 'Complete all required fields.',
        denied: 'Workspace owner access required.', waiting: 'Loading…', retry: 'Retry', search: 'Search project or title', cancel: 'Cancel',
      },
    }
    const css = `
      .mf-inbox{font:13px/1.55 var(--dsw-font-family);color:var(--dsw-alias-label-primary);padding:4px 0 24px;overflow-wrap:anywhere}
      .mf-inbox *{box-sizing:border-box}
      .mf-inbox :is(button,input,textarea,select){font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:8px 12px}
      .mf-inbox button{cursor:pointer;min-height:36px}
      .mf-inbox button:enabled:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .mf-inbox button:disabled{opacity:.6;cursor:wait}
      .mf-inbox button.primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);border-color:transparent}
      .mf-inbox button.primary:enabled:hover{background:var(--dsw-alias-button-primary-hover)}
      .mf-inbox :focus-visible{outline:2px solid var(--dsw-alias-chart-messages);outline-offset:2px}
      .mf-inbox :is(input,textarea){width:100%;display:block;margin:6px 0 14px}
      .mf-inbox textarea{min-height:96px;resize:vertical}
      .mf-inbox .line{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0}
      .mf-inbox .line strong{flex:1;min-width:140px;font-size:17px}
      .mf-inbox .filters button{border:0;padding:5px 9px;color:var(--dsw-alias-label-secondary)}
      .mf-inbox button[aria-pressed=true]{background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary);font-weight:600}
      .mf-inbox small{color:var(--dsw-alias-label-secondary);font-size:12px}
      .mf-inbox .ticket{display:flex;align-items:center;text-align:left;gap:12px;width:100%;border:0;border-radius:0;border-bottom:1px solid var(--dsw-alias-border-l1);padding:13px 5px}
      .mf-inbox .ticket>span:first-child{flex:1;min-width:0}
      .mf-inbox .ticket b{display:block;font-size:14px}
      .mf-inbox .ticket .preview{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.5;margin:3px 0;color:var(--dsw-alias-label-secondary)}
      .mf-inbox .ticket .badge{flex:none}
      .mf-inbox .ticket .failed:before,.mf-inbox .ticket .changed:before{background:var(--dsw-static-amber-600)}
      .mf-inbox .badge{display:inline-flex;align-items:center;gap:6px;font-size:12px}
      .mf-inbox .badge:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
      .mf-inbox .running:before{background:var(--dsw-alias-chart-messages)}
      .mf-inbox .decision:before{background:var(--dsw-static-amber-600)}
      .mf-inbox .fold{border-top:1px solid var(--dsw-alias-border-l1);padding:10px 0;color:var(--dsw-alias-label-secondary)}
      .mf-inbox .fold[open]{color:inherit}
      .mf-inbox .focus{margin:12px 0 18px;font-size:14px}
      .mf-inbox .focus p{margin:6px 0;white-space:pre-wrap;user-select:text}
      .mf-inbox h3{font-size:18px;margin:2px 0 10px}
      .mf-inbox .brief summary{font-weight:600}
      .mf-inbox .brief p{white-space:pre-wrap;margin:6px 0;user-select:text}
      .mf-inbox .verification{border-top:1px solid var(--dsw-alias-border-l2);padding-top:10px;margin-top:10px}
      .mf-inbox .verification strong{display:inline-block;font-weight:600;margin-right:8px}
      .mf-inbox .choice{display:flex;gap:8px;align-items:center;padding:10px 0}
      .mf-inbox input[type=checkbox]{margin:0;width:16px;height:16px;flex:none}
      .mf-inbox article.question{border-color:var(--dsw-static-amber-500)}
      .mf-inbox .review:before{background:var(--dsw-static-amber-500)}
      .mf-inbox .completed:before{background:var(--dsw-alias-chart-tools)}
      .mf-inbox article{padding:9px 14px;border-left:2px solid var(--dsw-alias-border-l2);margin:4px 0}
      .mf-inbox article p{margin:6px 0;white-space:pre-wrap;user-select:text}
      .mf-inbox article.draft{border-color:var(--dsw-alias-chart-messages);background:var(--dsw-alias-interactive-bg-hover)}
      .mf-inbox [role=alert]{padding:10px;border-left:3px solid var(--dsw-static-amber-500)}
      .mf-inbox select{width:100%;margin:6px 0;display:block;background:var(--dsw-alias-bg-base)}
      .mf-inbox .source{display:inline-block;padding:1px 7px;margin-right:6px;border-radius:6px;font-size:12px;font-weight:500;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
      .mf-inbox summary{cursor:pointer}
      .mf-inbox form.execution{margin:14px 0;padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px}
      .mf-inbox .execution div{margin:5px 0;overflow-wrap:anywhere}
      .mf-inbox .execution small{display:inline-block;min-width:74px;margin-right:8px}
      .mf-inbox code,.mf-inbox pre{font:12px/1.6 var(--dsh-font-family-code-default,monospace);white-space:pre-wrap;user-select:text}
      @media(max-width:480px){
        .mf-inbox .filters{gap:3px}
        .mf-inbox .filters button{padding-inline:6px}
      }
      @media(pointer:coarse){.mf-inbox button{min-height:44px}}
    `

    const time = at => new Date(at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
    const evidence = (item, t) => item.review?.verdict === 'unavailable'
      ? (item.review.evidence === 'checkoutChanged' ? t.checkoutChanged : t.reviewFailed)
      : item.question ?? item.review?.evidence

    function Paragraph({ text, t }) {
      if (!text) return null
      if (text.length <= 320 && text.split('\n').length <= 6) return h('p', null, text)
      const preview = Array.from(text).slice(0, 160).join('').split('\n').slice(0, 3).join('\n')
      return h('details', null, h('summary', null, preview, '… ', t.more), h('p', null, text))
    }

    function TaskMemory({ ticket, t, children }) {
      const { goal, pinned, decisions } = ticket.memory
      const updates = ticket.history.filter(item => item.action === 'append')
      return h('details', { className: 'fold brief' },
        h('summary', null, t.brief, updates.length > 0 && ' · ' + t.updates(updates.length)),
        h('small', null, t.details), h(Paragraph, { text: goal, t }),
        pinned && h('div', null, h('small', null, t.constraints), h(Paragraph, { text: pinned, t })),
        updates.map(item => h('div', { key: item.seq },
          h('small', null, item.origin ? t[item.origin.source] : t.append, ' · ', time(item.at)),
          h(Paragraph, { text: item.text, t }))),
        decisions.map(item => h('div', { key: item.seq },
          h('small', null, ['reviewFailed', 'checkoutChanged'].includes(item.question) ? t[item.question] : item.question),
          h(Paragraph, { text: item.answer, t }))),
        children)
    }

    function CurrentTask({ ticket, t }) {
      const { history, stage, memory } = ticket
      const latest = history.at(-1)
      const report = history.find(item => item.seq === memory.report)
      const paragraph = text => h(Paragraph, { text, t })
      const update = history.findLast(item => item.action === 'append')
      const goal = memory.goal.startsWith(ticket.title + '\n') ? memory.goal.slice(ticket.title.length).trim() : memory.goal
      const decision = stage === 'decision'
      const showDraft = stage === 'review' || stage === 'completed'
      return h('section', { className: 'focus' },
        goal !== ticket.title && paragraph(goal),
        update && (report?.action === 'superseded' || update.seq > (report?.seq ?? 0)) && h('div', null, h('small', null, t.append), paragraph(update.text)),
        ticket.worker?.status === 'active' && h('b', { role: 'status' }, t.active),
        latest.action === 'failed' && h('p', { role: 'alert' }, t[latest.text] || t.failed),
        latest.action === 'superseded' && h('small', null, t.superseded),
        decision && h('div', { role: 'alert' }, h('b', null, report.review?.verdict === 'revise' ? t.revise : t.question),
          paragraph(evidence(report, t))),
        showDraft && report && h(React.Fragment, null,
          h('small', null, t.report), paragraph(report.text),
          report.review?.verdict === 'pass' && h('div', { className: 'verification' },
            h('strong', null, t.pass), paragraph(evidence(report, t)))))
    }

    function History({ history, t }) {
      const [open, setOpen] = useState(false)
      return h('details', { className: 'fold history', onToggle: event => setOpen(event.currentTarget.open) },
        h('summary', null, t.history),
        open && history.map(item => h('article', { key: item.seq, className: item.action },
          h('small', null, t[item.action], ' · ', time(item.at)),
          item.origin && h('span', { className: 'source' }, t[item.origin.source]),
          item.text && h('p', null, item.action === 'failed' ? t[item.text] || t.failed : item.question && !item.review ? item.question : item.text),
          item.review && h('p', null, item.review.verdict === 'unavailable' ? t.verify : t[item.review.verdict], ' · ', evidence(item, t)),
          item.changes && h('details', null, h('summary', null, t.changes), h('pre', null, item.changes)))))
    }

    function previewText(focus, t) {
      if (!focus) return ''
      if (focus.kind === 'failed') return t[focus.reason] || t.failed
      if (focus.kind === 'superseded') return t.superseded
      if (focus.kind === 'decision' && ['checkoutChanged', 'reviewFailed'].includes(focus.preview)) return t[focus.preview]
      return focus.preview
    }

    async function post(data, signal) {
      const response = await fetch('/api/meshfin/inbox', {
        method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-meshfin-inbox': '1' },
        body: JSON.stringify(data),
      })
      const value = await response.json()
      if (!response.ok) throw new Error(value.error)
      return value
    }

    function InboxPage({ copy: t }) {
      const [imMissing, setImMissing] = useState(false)
      const [targets, setTargets] = useState([])
      const [chosen, setChosen] = useState('')
      const [rows, setRows] = useState([])
      const [ticket, setTicket] = useState(null)
      const [mode, setMode] = useState('list')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(true)
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState('all')
      const active = useRef(null)
      const pending = useRef(null)

      async function request(data) {
        if (active.current) return
        const controller = new AbortController()
        active.current = controller
        setBusy(true)
        setError('')
        try {
          const value = await post(data, controller.signal)
          if (controller.signal.aborted) return
          pending.current = null
          if (data.action === 'list') {
            setRows(value)
            setTicket(null)
            setMode('list')
          } else {
            setTicket(value)
            setMode('detail')
          }
        } catch (failure) {
          if (!controller.signal.aborted) setError(t[failure.message] || t.unavailable)
        } finally {
          if (active.current === controller) {
            active.current = null
            setBusy(false)
          }
        }
      }

      const executing = ticket?.worker?.status === 'active'
      const choices = targets.filter(route => route.project === ticket?.project)
      const selected = choices.find(route => route.id === chosen) ?? choices[0]
      const list = () => request({ action: 'list' })
      // Refresh only mounted, visible reads. A background response cannot navigate away from a form.
      useEffect(() => {
        if (busy || error || (mode !== 'list' && mode !== 'detail')) return
        const isList = mode === 'list'
        const data = isList ? { action: 'list' } : { action: 'detail', ticket: ticket.id }
        const polling = isList ? rows.some(row => row.executing) : executing
        const update = isList ? setRows : setTicket
        let controller, timer
        function cancel() {
          controller?.abort()
          clearTimeout(timer)
        }
        async function refresh() {
          cancel()
          if (document.hidden || active.current) return
          controller = new AbortController()
          const { signal } = controller
          try {
            const value = await post(data, signal)
            if (!signal.aborted && !active.current) update(value)
          } catch {
            if (!signal.aborted && !active.current) setError(t.unavailable)
          }
        }
        if (polling && !document.hidden) timer = setTimeout(refresh, 2000)
        document.addEventListener('visibilitychange', refresh)
        return () => {
          cancel()
          document.removeEventListener('visibilitychange', refresh)
        }
      }, [mode, busy, error, rows, ticket])
      useEffect(() => {
        const controller = new AbortController()
        post({ action: 'capabilities' }, controller.signal).then(value => {
          if (!controller.signal.aborted) {
            setTargets(value.targets)
            setImMissing(value.imMissing)
          }
        }).catch(() => { if (!controller.signal.aborted) setError(t.unavailable) })
        void list()
        return () => { controller.abort(); active.current?.abort(); active.current = null }
      }, [])
      function send(action, fields = {}) {
        const data = { action, ...fields, ...(ticket ? { ticket: ticket.id, revision: ticket.revision } : {}) }
        const key = JSON.stringify(data)
        if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() }
        void request({ ...data, request: pending.current.id })
      }
      function button(label, onClick, primary = false) {
        return h('button', { type: 'button', disabled: busy, onClick, className: primary ? 'primary' : '' }, label)
      }
      const source = id => id && h('span', { className: 'source' }, t[id])
      const badge = stage => h('span', { className: 'badge ' + stage }, t[stage])
      const can = action => ticket?.actions.includes(action)
      const dispatchable = can('run') && choices.length > 0
      const line = (...items) => h('div', { className: 'line' }, ...items)
      const view = action => { setMode(action); setError('') }
      const search = query.trim().toLowerCase()
      const filtered = rows.filter(row => [row.title, row.project, t[row.source], previewText(row.focus, t)]
        .join(' ').toLowerCase().includes(search))
      const counts = { all: filtered.length, focus: 0 }
      for (const row of filtered) {
        if (row.focus) counts.focus++
        counts[row.stage] = (counts[row.stage] || 0) + 1
      }
      const showFilter = stage => {
        if (stage === 'all' || stage === filter) return true
        if (stage === 'decision' || stage === 'review') return counts[stage] > 0 && counts[stage] < counts.focus
        return counts[stage] > 0
      }
      const shown = filtered.filter(row => filter === 'all' || (filter === 'focus' ? row.focus : row.stage === filter))
      const field = (name, label, maxLength) => h('label', null, label,
        h(name === 'text' ? 'textarea' : 'input', { name, maxLength, required: true, disabled: busy }))
      const workerForm = h('form', { className: 'execution', onSubmit(event) {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        send('run', { target: data.get('target'), ...(data.has('fresh') ? { fresh: true } : {}) })
      } }, h('label', null, t.target,
        h('select', { name: 'target', required: true, disabled: busy, value: selected?.id ?? '', onChange: event => setChosen(event.target.value) },
          choices.map(route => h('option', { key: route.id, value: route.id },
            [route.host === 'local' ? t.localHost : route.host, route.model, route.repository.split('/').at(-1)].join(' · '))))),
        h('div', null, h('code', null, selected?.repository)),
        selected?.reviewer
          ? h('div', null, h('b', null, t.reviewer + ' · ' + selected.reviewer), h('br'), h('small', null, t.readOnly))
          : h('div', null, t.noReview),
        ticket?.worker?.session && h('label', { className: 'choice' }, h('input', { type: 'checkbox', name: 'fresh' }), t.fresh),
        h('small', null, t.caution),
        line(h('button', { type: 'submit', className: 'primary', disabled: busy }, t.start), button(t.cancel, () => view('detail'))))
      const form = h('form', { key: mode, onSubmit(event) {
        event.preventDefault()
        send(mode, Object.fromEntries(new FormData(event.currentTarget)))
      } },
      mode === 'create' && field('project', t.project, 120),
      mode === 'create' && field('title', t.title, 200),
      mode === 'memory'
        ? h('label', null, t.constraints, h('textarea', { name: 'text', maxLength: 16000, required: true, disabled: busy,
          defaultValue: ticket.memory.pinned }))
        : field('text', mode === 'draft' ? t.result : mode === 'append' ? t.append : mode === 'answer' ? t.answer : t.details, 16000),
      mode === 'memory' && h('small', null, t.updateMemory),
      mode === 'append' && ticket?.stage === 'review' && h('small', null, t.note),
      line(h('button', { type: 'submit', disabled: busy, className: 'primary' }, t[mode]),
        button(t.cancel, () => view(ticket ? 'detail' : 'list'))))

      return h('div', { className: 'mf-inbox' },
        imMissing && h('p', { role: 'alert' }, t.disabledIm),
        error && h('p', { role: 'alert' }, error),
        mode === 'list' ? h(React.Fragment, null,
          line(h('strong', null, t.inbox), button(t.refresh, list), button(t.add, () => view('create'), true)),
          h('input', { type: 'search', value: query, placeholder: t.search, 'aria-label': t.search, onChange: e => setQuery(e.target.value) }),
          h('div', { className: 'line filters' }, ['all','focus','decision','review','pending','running','completed','stopped']
            .filter(showFilter).map(stage =>
            h('button', { key: stage, type: 'button', 'aria-pressed': filter === stage, onClick: () => setFilter(stage) },
              t[stage], ' ', counts[stage] || 0))),
          busy ? h('p', { role: 'status' }, t.waiting) : shown.length ? shown.map(row =>
            h('button', { key: row.id, className: 'ticket', onClick: () => request({ action: 'detail', ticket: row.id }) },
              h('span', null, h('b', null, row.title),
                row.focus && h('span', { className: 'preview' }, previewText(row.focus, t)),
                h('small', null, source(row.source), row.project, ' · ', time(row.updatedAt))),
              badge(row.focus?.kind === 'superseded' ? 'changed' : row.focus?.kind ?? row.stage)))
            : !error && h('p', null, filter === 'focus' && !search ? t.clear : t.empty))
          : ticket ? h(React.Fragment, null,
            line(button(t.back, list), badge(ticket.stage)),
            ticket.source && h('p', null, source(ticket.source),
              ticket.source === 'github' && ticket.history[0].origin.location.split('#')[0] + ' · ', t.external),
            h('small', null, ticket.project), h('h3', null, ticket.title),
            h(CurrentTask, { ticket, t }),
            mode === 'detail' ? line(
              executing && button(t.refresh, () => request({ action: 'detail', ticket: ticket.id })),
              dispatchable && button(ticket.worker?.status === 'failed' ? t.retryRun : ticket.worker ? t.resume : t.run,
                () => { setChosen(ticket.worker?.route ?? ''); view('run') }, true),
              can('claim') && button(t.claim, () => send('claim'), !dispatchable),
              can('draft') && button(t.draft, () => view('draft'), !dispatchable),
              can('answer') && button(t.answer, () => view('answer'), true),
              can('approve') && button(t.approve, () => send('approve'), true),
              can('append') && button(t.append, () => view('append')))
              : mode === 'run' ? workerForm : mode === 'stop'
                ? line(button(t.stopConfirm, () => send('stop')), button(t.cancel, () => view('detail'))) : form,
            h(TaskMemory, { ticket, t },
              mode === 'detail' && can('memory') && button(t.memory, () => view('memory'))),
            ticket.history.at(-1).changes && h('details', { className: 'fold' },
              h('summary', null, t.changes), h('pre', null, ticket.history.at(-1).changes)),
            h(History, { history: ticket.history, t }),
            mode === 'detail' && can('stop') && h('details', { className: 'fold' },
              h('summary', null, t.manage), button(t.stop, () => view('stop'))))
          : form)
    }

    function apply(ctx) {
      const copy = () => ctx.locale.getSnapshot().active.startsWith('zh') ? labels.zh : labels.en
      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = css
        document.head.append(style)
        return () => style.remove()
      }, 'Meshfin inbox styles')
      // Only replace the local build fallback. Explicit profile and viewer names take precedence.
      ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register(
        { name: 'sidebar.brand.name', priority: 10 }, () => h('strong', null, 'Meshfin')))
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section', id: 'meshfin-inbox', order: 29, label: () => copy().inbox,
        inject: () => ({ copy: copy() }),
      }, InboxPage))
    }
    return { apply, inject: ['slots', 'locale'] }
  },
})
