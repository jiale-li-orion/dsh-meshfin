/** Owner commands and authenticated message intake share one ticket journal. */
import { Engine } from './core/engine.js'
import { ticketStage } from './core/stage.js'
import { latestAssignment } from './core/model.js'
import { taskMemory } from './memory.js'
import { Store } from './store.js'

export class InboxError extends Error {
  constructor(status, code) { super(code); this.status = status }
}

function requireInput(condition) {
  if (!condition) throw new InboxError(400, 'invalid')
}

function text(value, max) {
  requireInput(typeof value === 'string' && value.trim() && value.length <= max && !value.includes('\0'))
  return value.trim()
}

function parse(value) {
  requireInput(value && typeof value === 'object' && !Array.isArray(value))
  const { action } = value
  requireInput(['memory', 'answer', 'run', 'create', 'claim', 'append', 'draft', 'approve', 'stop'].includes(action))
  const request = text(value.request, 128)
  requireInput(!/^(worker|intake):/.test(request))
  const cmd = { action, request }
  if (action === 'run') {
    cmd.target = text(value.target, 128)
    if (value.fresh !== undefined) {
      requireInput(typeof value.fresh === 'boolean')
      cmd.fresh = value.fresh
    }
  }
  if (action === 'create') {
    cmd.project = text(value.project, 120)
    cmd.title = text(value.title, 200)
  } else {
    cmd.ticket = text(value.ticket, 64)
    requireInput(Number.isSafeInteger(value.revision) && value.revision > 0)
    cmd.revision = value.revision
  }
  if (['memory', 'answer', 'create', 'append', 'draft'].includes(action)) cmd.text = text(value.text, 16000)
  requireInput(Object.keys(value).every(k => Object.hasOwn(cmd, k)))
  return cmd
}

const policy = {
  version: 'owner-and-listed-sources-v2', paused: false,
  gate: trigger => trigger.human && (trigger.source === 'local' ? trigger.actor.id === 'owner'
    : ['lark', 'qq', 'github'].includes(trigger.source) && trigger.meta.admitted === true)
    ? { admissible: true, strength: 'explicit', basis: { via: 'listed', sender: trigger.actor.id } }
    : { admissible: false, reason: 'not admitted' },
  revalidate: mandate => mandate.policyVersion === policy.version && mandate.basis.sender === 'owner',
  admitsInferred: () => false,
}

function unavailable() { throw new Error('Automatic action unavailable in local inbox') }

function stage(ticket) {
  const current = ticketStage(ticket)
  if (current.stage === 'ended') return ticket.ended.outcome === 'completed' ? 'completed' : 'stopped'
  if (current.action === 'answer') return 'decision'
  if (current.action === 'queued') return 'pending'
  return current.stage === 'idle' && latestAssignment(ticket)?.report?.state === 'waiting' ? 'review' : 'running'
}

// Both the UI and the transactional write path use the same owner transitions.
// Incoming messages have a separate, append-only permission while a run is active.
const ownerActions = {
  pending: ['claim', 'run', 'memory', 'append', 'stop'],
  running: ['draft', 'run', 'memory', 'append', 'stop'],
  review: ['approve', 'memory', 'append', 'stop'],
  decision: ['answer', 'stop'],
  stopped: [], completed: [],
}

function actionsFor(status, worker) {
  return worker?.status === 'active' ? ['stop'] : ownerActions[status]
}

// Owner attention is a list projection, never a new lifecycle state or permission.
const priority = ['decision', 'failed', 'superseded', 'review']

function attention(ticket, status, latestAction) {
  const report = latestAssignment(ticket)?.report
  if (status === 'running') {
    if (report?.state === 'failed') return { kind: 'failed', reason: report.summary }
    if (latestAction === 'superseded') return { kind: 'superseded' }
  }
  const text = status === 'decision' ? ticket.attention.question : status === 'review' ? report.summary : null
  if (!text) return
  const line = text.trim().split('\n', 1)[0]
  const preview = Array.from(line).slice(0, 120).join('')
  return { kind: status, preview: preview === text ? preview : preview + '…' }
}

function journalEntry({ seq, body, at }) {
  const { action, text, target, changes, head, origin, review, question } = JSON.parse(body)
  const entry = { seq, action, at }
  for (const [key, value] of Object.entries({ text, target, changes, head, origin, review, question })) {
    if (value !== undefined) entry[key] = value
  }
  return entry
}

export class Inbox {
  #store
  #engine

  constructor(directory) {
    const repo = this.#store = new Store(directory)
    this.#engine = new Engine({
      repo, policy: () => policy,
      scope: { scope: trigger => ({ listened: trigger.source === 'local' || trigger.meta.admitted === true, observed: false }) },
      assessor: { request: unavailable },
      // Pending assignments and pending inputs stay in SQLite until the owner acts.
      executor: { start() {}, deliver() {}, stop() {} },
      outbox: { send: unavailable, status: () => undefined, withdraw() {} },
    })
  }

  close() { this.#store.close() }

  /** A journal sequence is also the version that guards the next write from another device. */
  #summary(ticket, revision) {
    return {
      id: ticket.id, project: ticket.mandate.scope, title: ticket.title,
      stage: stage(ticket), revision, updatedAt: ticket.updatedAt,
      ...(ticket.mandate.actor.source === 'local' ? {} : { source: ticket.mandate.actor.source }),
    }
  }

  list() {
    // Seek the last action and active run through the existing ticket indexes.
    const rows = this.#store.db.prepare(`
      SELECT r.body, a.seq AS revision, json_extract(a.body, '$.action') AS action,
             EXISTS(SELECT 1 FROM runs WHERE ticket=r.id AND status='active') AS executing
      FROM records r JOIN actions a ON a.seq=(SELECT max(seq) FROM actions WHERE ticket=r.id)
      WHERE r.kind='ticket' ORDER BY a.seq DESC
    `).all().map(row => {
      const ticket = JSON.parse(row.body)
      const summary = this.#summary(ticket, row.revision)
      const focus = attention(ticket, summary.stage, row.action)
      if (focus) summary.focus = focus
      if (row.executing) summary.executing = true
      return summary
    })
    const rank = row => row.focus ? priority.indexOf(row.focus.kind) : priority.length
    return rows.sort((a, b) => rank(a) - rank(b))
  }

  detail(id) {
    return this.#store.atomic(() => {
      const ticket = this.#store.tickets.get(text(id, 64))
      if (!ticket) throw new InboxError(404, 'missing')
      const history = this.#store.db.prepare('SELECT seq, body, at FROM actions WHERE ticket=? ORDER BY seq')
        .all(ticket.id).map(journalEntry)
      const last = this.#last(ticket.id)
      if (last) delete last.binding
      const summary = this.#summary(ticket, history.at(-1).seq)
      return {
        ...summary, history, memory: taskMemory(history), actions: actionsFor(summary.stage, last),
        ...(last ? { worker: last } : {}),
      }
    })
  }

  /** Only the configured adapters call this method. External events can add instructions, never dispatch work. */
  ingest(event) {
    const { message, aliases, parent, thread, project, source, sender, location, nativeId } = event
    const db = this.#store.db
    return this.#store.atomic(() => {
      const lookup = db.prepare("SELECT body FROM records WHERE kind='inbound' AND id=?")
      const get = id => {
        const row = id && lookup.get(id)
        return row && JSON.parse(row.body).ticket
      }
      if ([message, ...aliases].some(get)) return 'duplicate'
      const ticket = get(parent ?? thread)
      if (parent && !ticket) return 'ignored'
      const origin = { source, sender, location, nativeId }
      const at = new Date().toISOString()
      const cmd = { request: 'intake:' + message, text: text(event.text, 16000), origin }
      let id
      if (ticket) {
        const current = this.detail(ticket)
        if (current.project !== project || current.source !== source || ['completed', 'stopped'].includes(current.stage)) return 'ignored'
        Object.assign(cmd, { action: 'append', ticket, revision: current.revision })
        id = this.#change(cmd, at)
      } else {
        Object.assign(cmd, { action: 'create', project, title: text(event.title, 200) })
        id = this.#create(cmd, at)
      }
      db.prepare('INSERT INTO actions(request,ticket,body,at) VALUES(?,?,?,?)').run(cmd.request, id, JSON.stringify(cmd), at)
      const link = db.prepare("INSERT INTO records(kind,id,body) VALUES('inbound',?,?)")
      const references = new Set([message, ...aliases])
      if (thread && !ticket) references.add(thread)
      for (const ref of references) link.run(ref, JSON.stringify({ ticket: id }))
      return cmd.action
    })
  }

  /** Accept an explicit owner command. The transport authenticates the owner before dispatch. */
  dispatch(value, workers) {
    const cmd = parse(value)
    const body = JSON.stringify(cmd)
    const store = this.#store
    let launch
    const result = store.atomic(() => {
      const prior = store.db.prepare('SELECT ticket,body FROM actions WHERE request=?').get(cmd.request)
      if (prior) {
        if (prior.body !== body) throw new InboxError(409, 'reused')
        return this.detail(prior.ticket)
      }
      const at = new Date().toISOString()
      const id = cmd.action === 'create' ? this.#create(cmd, at) : this.#change(cmd, at)
      const { lastInsertRowid: seq } = store.db.prepare('INSERT INTO actions(request,ticket,body,at) VALUES(?,?,?,?)')
        .run(cmd.request, id, body, at)
      if (cmd.action === 'run') {
        const task = this.detail(id)
        const route = workers?.resolve(cmd.target, task.project)
        if (!route) throw new InboxError(403, 'denied')
        const previous = this.#last(id)
        if (previous && previous.binding !== route.binding) throw new InboxError(409, 'binding')
        if (cmd.fresh && previous) previous.session = null
        store.db.prepare(`INSERT INTO runs(seq,ticket,route,binding,status,session,base,worktree)
          VALUES(?,?,?,?,'active',?,?,?)`).run(seq, id, route.id, route.binding,
          previous?.session ?? null, previous?.base ?? null, previous?.worktree ?? null)
        launch = { task, route, seq, previous }
      }
      if (cmd.action === 'stop') {
        store.db.prepare("UPDATE runs SET status='stopped',finished=? WHERE ticket=? AND status='active'").run(at, id)
      }
      return this.detail(id)
    })
    // Side effects begin only after the dispatch and the execution identity commit.
    if (launch) workers.start(launch)
    if (cmd.action === 'stop') workers?.cancel(result.id)
    return result
  }

  #revision(id) {
    return this.#store.db.prepare('SELECT max(seq) AS revision FROM actions WHERE ticket=?').get(id).revision
  }

  #last(id) {
    return this.#store.db.prepare('SELECT * FROM runs WHERE ticket=? ORDER BY seq DESC LIMIT 1').get(id)
  }

  recordWorker(seq, { session, worktree, base }) {
    this.#store.db.prepare(`UPDATE runs SET session=coalesce(?,session),worktree=coalesce(?,worktree),base=coalesce(?,base)
      WHERE seq=? AND status='active'`).run(session ?? null, worktree ?? null, base ?? null, seq)
  }

  finishWorker(seq, { result, failure, changes, head, review, question }) {
    const db = this.#store.db
    return this.#store.atomic(() => {
      const run = db.prepare("SELECT * FROM runs WHERE seq=? AND status='active'").get(seq)
      if (!run) return false
      const at = new Date().toISOString()
      const id = run.ticket
      const cmd = { ticket: id, request: 'worker:' + seq, revision: seq,
        action: failure ? 'failed' : 'draft', text: failure || text(result, 16000) }
      if (!failure && review) cmd.review = review
      if (!failure && changes) cmd.changes = changes
      if (!failure && head) cmd.head = head
      db.prepare('UPDATE runs SET status=?,finished=? WHERE seq=?').run(failure ? 'failed' : 'completed', at, seq)
      if (!failure && this.#revision(id) !== seq) {
        cmd.action = 'superseded'
        this.#engine.report(id, { state: 'progress', summary: 'New instructions received during execution' })
      } else if (failure) this.#engine.report(id, { state: 'failed', summary: failure })
      else if (question || (review && review.verdict !== 'pass')) {
        cmd.action = 'question'
        cmd.question = question || review.evidence
        this.#engine.report(id, { state: 'blocked', summary: cmd.text, question: cmd.question })
      } else this.#change(cmd, at)
      db.prepare('INSERT INTO actions(request,ticket,body,at) VALUES(?,?,?,?)').run(cmd.request, id, JSON.stringify(cmd), at)
      return true
    })
  }

  recoverWorkers() {
    for (const { seq } of this.#store.db.prepare("SELECT seq FROM runs WHERE status='active'").all()) {
      this.finishWorker(seq, { failure: 'interrupted' })
    }
  }

  #message(cmd, thread, at) {
    const source = cmd.origin?.source ?? 'local'
    const original = cmd.action === 'append' ? this.#store.triggers.get(thread) : undefined
    const result = this.#engine.receive({
      id: cmd.request, threads: original?.threads ?? [{ source, id: thread }], at, text: cmd.text,
      human: true, source, actor: { source, id: cmd.origin?.sender ?? 'owner' },
      meta: cmd.origin ? { ...cmd.origin, admitted: true } : {},
    })
    if (result !== 'stored') throw new InboxError(409, 'reused')
  }

  #create(cmd, at) {
    this.#message(cmd, cmd.request, at)
    const decision = this.#engine.decide(cmd.request, {
      kind: 'accept', title: cmd.title, scope: cmd.project, reason: cmd.origin ? 'Explicit allowlisted ticket' : 'Explicit owner request',
    })
    if (!decision.ticketId) throw new InboxError(403, 'denied')
    return decision.ticketId
  }

  #change(cmd, at) {
    const id = cmd.ticket
    const ticket = this.#store.tickets.get(id)
    if (!ticket) throw new InboxError(404, 'missing')
    if (this.#revision(id) !== cmd.revision) throw new InboxError(409, 'stale')
    const status = stage(ticket)
    const last = this.#last(id)
    if (status === 'stopped' || status === 'completed') throw new InboxError(409, 'closed')
    if (!(cmd.origin && cmd.action === 'append') && !actionsFor(status, last).includes(cmd.action)) {
      throw new InboxError(409, last?.status === 'active' ? 'busy' : 'transition')
    }
    const assignment = latestAssignment(ticket)
    const engine = this.#engine
    if (cmd.action === 'run') {
      if (status === 'pending') engine.assignmentStarted(id, assignment.id)
      engine.report(id, { state: 'progress', summary: 'Worker requested' })
    } else if (cmd.action === 'stop') engine.stopTicket(id, 'Stopped by owner')
    else if (cmd.action === 'claim') engine.assignmentStarted(id, assignment.id)
    else if (cmd.action === 'answer') {
      engine.note(id, cmd.text)
      engine.report(id, { state: 'progress', summary: 'Owner decision recorded', question: null })
    } else if (cmd.action === 'memory') {
      engine.note(id, cmd.text)
      if (status === 'review') engine.report(id, { state: 'progress', summary: 'Constraints changed' })
    } else if (cmd.action === 'append') {
      this.#message(cmd, ticket.origin.triggerId, at)
      if (status === 'review') engine.report(id, { state: 'progress', summary: 'Revision requested' })
    } else if (cmd.action === 'draft') {
      engine.inputsDelivered(id, assignment.id, ticket.undelivered)
      engine.inputsRead(id, ticket.undelivered)
      engine.report(id, { state: 'waiting', summary: cmd.text })
    } else if (cmd.action === 'approve') {
      engine.report(id, { state: 'ready', summary: assignment.report.summary })
    } else throw new InboxError(409, 'transition')
    return id
  }
}
