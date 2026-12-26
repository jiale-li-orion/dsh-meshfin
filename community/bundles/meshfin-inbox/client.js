window.__ModuleLoader__.load({
  id: '@muwinds/dsh-meshfin-inbox',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React
    const labels = {
      zh: {
        disabledIm: '已配置消息来源，但 IM 服务未加载。请先启用 IM 插件。',
        superseded: '已收到新要求 · 本次结果仅供参考', lark: '飞书', qq: 'QQ', github: 'GitHub',
        origin: '消息来源', author: '发送人', message: '消息 ID', external: '外部请求 · 派单前请核对来源和要求。',
        run: '派给 Worker', start: '确认执行', target: '执行主机和模型', active: 'Worker 正在执行',
        working: '在独立工作树中运行，结果由你验收。', caution: '任务说明会发送给所选模型，允许修改工作树。请先核对项目。',
        failed: '执行未完成', binding: '此任务已绑定其他工作树，请选择原主机和仓库。', busy: '已有 Worker 正在执行。',
        interrupted: '执行被中断，请核对工作树再重试。', preparation: '无法准备独立工作树，请检查仓库与目录权限。',
        incomplete: '未收到有效的完成结果，请检查模型、凭据及会话。', timeout: '执行超时，请检查工作树。',
        transport: '无法连接执行环境或连接已中断。', protocol: 'Worker 返回了无效响应。',
        oversize: '结果超长，请要求 Worker 精简报告。', execution: '执行失败，请检查运行环境。', input: '任务输入失败。',
        checkout: '工作树', session: '执行会话', changes: '文件变化', base: '起始提交', head: '当前提交',
        localHost: '本机', resume: '继续执行', retryRun: '重试执行',
        inbox: '任务收件箱', add: '新建任务', project: '项目', title: '任务标题', create: '创建任务', append: '补充要求',
        claim: '领取任务', draft: '提交结果草稿', approve: '验收完成', stop: '停止任务', stopConfirm: '确认停止',
        pending: '待领取', running: '处理中', review: '待验收', completed: '已完成', stopped: '已停止',
        all: '全部', refresh: '刷新', back: '返回列表', empty: '暂无任务', details: '目标与验收条件',
        result: '记录结果和验证证据', note: '补充要求会将待验收的任务退回处理。', local: '本地手动处理 · 不自动执行或发送',
        unavailable: '操作失败，请刷新后重试。', stale: '任务已更新，请返回列表刷新后核对。', invalid: '请填写所有必填内容。',
        denied: '需要工作台所有者权限。', waiting: '正在读取…', retry: '重试', search: '搜索项目或标题', cancel: '取消',
      },
      en: {
        disabledIm: 'IM sources are configured but the IM service is not loaded. Enable the IM bundle.',
        superseded: 'New instructions arrived · Previous result', lark: 'Feishu', qq: 'QQ', github: 'GitHub',
        origin: 'Source', author: 'Sender', message: 'Message ID', external: 'External request · Review the sender and instructions before dispatch.',
        run: 'Assign worker', start: 'Start run', target: 'Execution host and model', active: 'Worker running',
        working: 'Runs in a separate worktree with human review.', caution: 'Instructions go to the selected model. Check the project before allowing worktree edits.',
        failed: 'Run incomplete', binding: 'Select the original repository and host to reuse this worktree.', busy: 'A worker is already running.',
        interrupted: 'Interrupted. Inspect the worktree before retrying.', preparation: 'Check the repository and worktree permissions.',
        incomplete: 'No confirmed result. Check the model, credentials and session.', timeout: 'Timed out. Inspect the worktree.',
        transport: 'Host unreachable or connection lost.', protocol: 'Unexpected worker response.',
        oversize: 'Report too long. Ask for a shorter result.', execution: 'Check the execution environment.', input: 'Task input failed.',
        checkout: 'Worktree', session: 'Worker session', changes: 'File changes', base: 'Base commit', head: 'Current commit',
        localHost: 'Local', resume: 'Resume worker', retryRun: 'Retry run',
        inbox: 'Task inbox', add: 'New task', project: 'Project', title: 'Task title', create: 'Create task', append: 'Add instructions',
        claim: 'Claim task', draft: 'Submit draft', approve: 'Accept result', stop: 'Stop task', stopConfirm: 'Confirm stop',
        pending: 'Pending', running: 'In progress', review: 'In review', completed: 'Completed', stopped: 'Stopped',
        all: 'All', refresh: 'Refresh', back: 'Back to tasks', empty: 'No tasks', details: 'Goal and acceptance criteria',
        result: 'Record the result and verification evidence', note: 'Adding instructions returns this draft to work.',
        local: 'Manual tasks · No automatic execution or delivery', unavailable: 'Request failed. Refresh and try again.',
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
      .mf-inbox .badge{display:inline-flex;align-items:center;gap:6px;font-size:12px}
      .mf-inbox .badge:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
      .mf-inbox .running:before{background:var(--dsw-alias-chart-messages)}
      .mf-inbox .review:before{background:var(--dsw-static-amber-500)}
      .mf-inbox .completed:before{background:var(--dsw-alias-chart-tools)}
      .mf-inbox article{padding:9px 14px;border-left:2px solid var(--dsw-alias-border-l2);margin:4px 0}
      .mf-inbox article p{margin:6px 0;white-space:pre-wrap;user-select:text}
      .mf-inbox article.draft{border-color:var(--dsw-alias-chart-messages);background:var(--dsw-alias-interactive-bg-hover)}
      .mf-inbox [role=alert]{padding:10px;border-left:3px solid var(--dsw-static-amber-500)}
      .mf-inbox select{width:100%;margin:6px 0;display:block;background:var(--dsw-alias-bg-base)}
      .mf-inbox .source{display:inline-block;padding:1px 7px;margin-right:6px;border-radius:6px;font-size:12px;font-weight:500;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
      .mf-inbox details.origin{margin:6px 0;color:var(--dsw-alias-label-secondary);font-size:12px;user-select:text}
      .mf-inbox summary{cursor:pointer}
      .mf-inbox .execution{margin:14px 0;padding:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px}
      .mf-inbox .execution div{margin:5px 0;overflow-wrap:anywhere}
      .mf-inbox .execution small{display:inline-block;min-width:74px;margin-right:8px}
      .mf-inbox code,.mf-inbox pre{font:12px/1.6 var(--dsh-font-family-code-default,monospace);white-space:pre-wrap;user-select:text}
      .mf-inbox .failed{border-color:var(--dsw-static-amber-500)}
      @media(pointer:coarse){.mf-inbox button{min-height:44px}}
    `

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
          const response = await fetch('/api/meshfin/inbox', {
            method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json', 'x-meshfin-inbox': '1' },
            body: JSON.stringify(data),
          })
          const value = await response.json()
          if (controller.signal.aborted) return
          if (!response.ok) {
            setError(t[value.error] || t.unavailable)
            return
          }
          pending.current = null
          if (data.action === 'list') {
            setRows(value)
            setTicket(null)
            setMode('list')
          } else {
            setTicket(value)
            setMode('detail')
          }
        } catch {
          if (!controller.signal.aborted) setError(t.unavailable)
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
      useEffect(() => {
        const controller = new AbortController()
        fetch('/api/meshfin/inbox', {
          method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json', 'x-meshfin-inbox': '1' },
          body: JSON.stringify({ action: 'capabilities' }),
        }).then(async response => {
          if (!response.ok) throw new Error('Unavailable')
          const value = await response.json()
          if (!controller.signal.aborted) {
            setTargets(value.targets)
            setImMissing(value.imMissing)
          }
        }).catch(() => { if (!controller.signal.aborted) setError(t.unavailable) })
        void list()
        return () => { controller.abort(); active.current?.abort(); active.current = null }
      }, [])
      useEffect(() => {
        if (!executing || mode !== 'detail' || busy || error) return
        const timer = setTimeout(() => request({ action: 'detail', ticket: ticket.id }), 2000)
        return () => clearTimeout(timer)
      }, [ticket, mode, busy, error])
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
      const time = at => new Date(at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
      const line = (...items) => h('div', { className: 'line' }, ...items)
      const view = action => { setMode(action); setError('') }
      const search = query.trim().toLowerCase()
      const filtered = rows.filter(row => (row.title + ' ' + row.project + ' ' + (t[row.source] || '')).toLowerCase().includes(search))
      const shown = filtered.filter(row => filter === 'all' || row.stage === filter)
      const field = (name, label, maxLength) => h('label', null, label,
        h(name === 'text' ? 'textarea' : 'input', { name, maxLength, required: true, disabled: busy }))
      const workerForm = h('form', { className: 'execution', onSubmit(event) {
        event.preventDefault()
        send('run', { target: new FormData(event.currentTarget).get('target') })
      } }, h('label', null, t.target,
        h('select', { name: 'target', required: true, disabled: busy, value: selected?.id ?? '', onChange: event => setChosen(event.target.value) },
          choices.map(route => h('option', { key: route.id, value: route.id },
            [route.host === 'local' ? t.localHost : route.host, route.provider + '/' + route.model, route.id].join(' · '))))),
        h('div', null, h('code', null, selected?.repository)),
        h('small', null, t.caution),
        line(h('button', { type: 'submit', className: 'primary', disabled: busy }, t.start), button(t.cancel, () => view('detail'))))
      const form = h('form', { key: mode, onSubmit(event) {
        event.preventDefault()
        send(mode, Object.fromEntries(new FormData(event.currentTarget)))
      } },
      mode === 'create' && field('project', t.project, 120),
      mode === 'create' && field('title', t.title, 200),
      field('text', mode === 'draft' ? t.result : mode === 'append' ? t.append : t.details, 16000),
      mode === 'append' && ticket?.stage === 'review' && h('small', null, t.note),
      line(h('button', { type: 'submit', disabled: busy, className: 'primary' }, t[mode]),
        button(t.cancel, () => view(ticket ? 'detail' : 'list'))))

      return h('div', { className: 'mf-inbox' },
        h('small', null, targets.length ? t.working : t.local),
        imMissing && h('p', { role: 'alert' }, t.disabledIm),
        error && h('p', { role: 'alert' }, error),
        mode === 'list' ? h(React.Fragment, null,
          line(h('strong', null, t.inbox), button(t.refresh, list), button(t.add, () => view('create'), true)),
          h('input', { type: 'search', value: query, placeholder: t.search, 'aria-label': t.search, onChange: e => setQuery(e.target.value) }),
          h('div', { className: 'line filters' }, ['all','pending','running','review','completed','stopped'].map(stage =>
            h('button', { key: stage, type: 'button', 'aria-pressed': filter === stage, onClick: () => setFilter(stage) },
              t[stage], ' ', stage === 'all' ? filtered.length : filtered.filter(row => row.stage === stage).length))),
          busy ? h('p', { role: 'status' }, t.waiting) : shown.length ? shown.map(row =>
            h('button', { key: row.id, className: 'ticket', onClick: () => request({ action: 'detail', ticket: row.id }) },
              h('span', null, h('b', null, row.title), h('small', null, source(row.source), row.project, ' · ', time(row.updatedAt))), badge(row.stage)))
            : !error && h('p', null, t.empty))
          : ticket ? h(React.Fragment, null,
            line(button(t.back, list), badge(ticket.stage)),
            ticket.source && h('p', null, source(ticket.source), t.external),
            h('small', null, ticket.project), h('h3', null, ticket.title),
            ticket.worker && h('div', { className: 'execution' },
              h('b', { role: 'status' }, executing ? t.active : ticket.worker.route),
              [['checkout', ticket.worker.worktree], ['session', ticket.worker.session], ['base', ticket.worker.base]]
                .map(([name, value]) => value && h('div', { key: name }, h('small', null, t[name]), h('code', null, value)))),
            ticket.history.map(item => h('article', { key: item.seq, className: item.action },
              h('small', null, t[item.action], ' · ', time(item.at)), item.target && h('p', null, item.target),
              item.origin && h('details', { className: 'origin' },
                h('summary', null, t.origin, ' · ', t[item.origin.source], ' · ', item.origin.location),
                h('div', null, t.author, ' · ', item.origin.sender),
                h('div', null, t.message, ' · ', item.origin.nativeId)),
              item.text && h('p', null, item.action === 'failed' ? t[item.text] || t.unavailable : item.text),
              item.head && h('div', null, h('small', null, t.head + ' '), h('code', null, item.head)),
              item.changes && h('details', null, h('summary', null, t.changes), h('pre', null, item.changes)))),
            mode === 'detail' ? line(
              executing && button(t.refresh, () => request({ action: 'detail', ticket: ticket.id })),
              !executing && ['pending','running'].includes(ticket.stage) && choices.length > 0 &&
                button(ticket.worker?.status === 'failed' ? t.retryRun : ticket.worker ? t.resume : t.run, () => { setChosen(ticket.worker?.route ?? ''); view('run') }, true),
              !executing && ticket.stage === 'pending' && button(t.claim, () => send('claim'), true),
              !executing && ticket.stage === 'running' && button(t.draft, () => view('draft'), true),
              ticket.stage === 'review' && button(t.approve, () => send('approve'), true),
              !executing && !['completed','stopped'].includes(ticket.stage) && button(t.append, () => view('append')),
              !['completed','stopped'].includes(ticket.stage) && button(t.stop, () => view('stop')))
              : mode === 'run' ? workerForm : mode === 'stop' ? line(button(t.stopConfirm, () => send('stop')), button(t.cancel, () => view('detail'))) : form)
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
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section', id: 'meshfin-inbox', order: 29, label: () => copy().inbox,
        inject: () => ({ copy: copy() }),
      }, InboxPage))
    }
    return { apply, inject: ['slots', 'locale'] }
  },
})
