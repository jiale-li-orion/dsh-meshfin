window.__ModuleLoader__.load({
  id: '@muwinds/dsh-meshfin-inbox',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React
    const labels = {
      zh: {
        inbox: '任务收件箱', add: '新建任务', project: '项目', title: '任务标题', create: '创建任务', append: '补充要求',
        claim: '领取任务', draft: '提交结果草稿', approve: '验收完成', stop: '停止任务', stopConfirm: '确认停止',
        pending: '待领取', running: '处理中', review: '待验收', completed: '已完成', stopped: '已停止',
        all: '全部', refresh: '刷新', back: '返回列表', empty: '暂无任务', details: '目标与验收条件',
        result: '记录结果和验证证据', note: '补充要求会将待验收的任务退回处理。', local: '本地手动处理 · 不自动执行或发送',
        unavailable: '操作失败，请刷新后重试。', stale: '任务已更新，请返回列表刷新后核对。', invalid: '请填写所有必填内容。',
        denied: '需要工作台所有者权限。', waiting: '正在读取…', retry: '重试', search: '搜索项目或标题', cancel: '取消',
      },
      en: {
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
      .mf-inbox :is(button,input,textarea){font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:8px 12px}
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
      @media(pointer:coarse){.mf-inbox button{min-height:44px}}
    `

    function InboxPage({ copy: t }) {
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

      const list = () => request({ action: 'list' })
      useEffect(() => {
        void list()
        return () => { active.current?.abort(); active.current = null }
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
      const badge = stage => h('span', { className: 'badge ' + stage }, t[stage])
      const time = at => new Date(at).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
      const line = (...items) => h('div', { className: 'line' }, ...items)
      const view = action => { setMode(action); setError('') }
      const search = query.trim().toLowerCase()
      const filtered = rows.filter(row => (row.title + ' ' + row.project).toLowerCase().includes(search))
      const shown = filtered.filter(row => filter === 'all' || row.stage === filter)
      const field = (name, label, maxLength) => h('label', null, label,
        h(name === 'text' ? 'textarea' : 'input', { name, maxLength, required: true, disabled: busy }))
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
        h('small', null, t.local),
        error && h('p', { role: 'alert' }, error),
        mode === 'list' ? h(React.Fragment, null,
          line(h('strong', null, t.inbox), button(t.refresh, list), button(t.add, () => view('create'), true)),
          h('input', { type: 'search', value: query, placeholder: t.search, 'aria-label': t.search, onChange: e => setQuery(e.target.value) }),
          h('div', { className: 'line filters' }, ['all','pending','running','review','completed','stopped'].map(stage =>
            h('button', { key: stage, type: 'button', 'aria-pressed': filter === stage, onClick: () => setFilter(stage) },
              t[stage], ' ', stage === 'all' ? filtered.length : filtered.filter(row => row.stage === stage).length))),
          busy ? h('p', { role: 'status' }, t.waiting) : shown.length ? shown.map(row =>
            h('button', { key: row.id, className: 'ticket', onClick: () => request({ action: 'detail', ticket: row.id }) },
              h('span', null, h('b', null, row.title), h('small', null, row.project, ' · ', time(row.updatedAt))), badge(row.stage)))
            : !error && h('p', null, t.empty))
          : ticket ? h(React.Fragment, null,
            line(button(t.back, list), badge(ticket.stage)),
            h('small', null, ticket.project), h('h3', null, ticket.title),
            ticket.history.map(item => h('article', { key: item.seq, className: item.action },
              h('small', null, t[item.action], ' · ', time(item.at)), item.text && h('p', null, item.text))),
            mode === 'detail' ? line(
              ticket.stage === 'pending' && button(t.claim, () => send('claim'), true),
              ticket.stage === 'running' && button(t.draft, () => view('draft'), true),
              ticket.stage === 'review' && button(t.approve, () => send('approve'), true),
              !['completed','stopped'].includes(ticket.stage) && button(t.append, () => view('append')),
              !['completed','stopped'].includes(ticket.stage) && button(t.stop, () => view('stop')))
              : mode === 'stop' ? line(button(t.stopConfirm, () => send('stop')), button(t.cancel, () => view('detail'))) : form)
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
