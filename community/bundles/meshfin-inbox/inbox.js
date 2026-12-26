/** Owner commands and authenticated message intake share one ticket journal. */
import { Engine } from './core/engine.js'
import { latestAssignment } from './core/model.js'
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
  requireInput(['run', 'create', 'claim', 'append', 'draft', 'approve', 'stop'].includes(action))
  const request = text(value.request, 128)
  requireInput(!/^(worker|intake):/.test(request))
  const cmd = { action, request }
  if (action === 'run') cmd.target = text(value.target, 128)
  if (action === 'create') {
    cmd.project = text(value.project, 120)
    cmd.title = text(value.title, 200)
  } else {
    cmd.ticket = text(value.ticket, 64)
    requireInput(Number.isSafeInteger(value.revision) && value.revision > 0)
    cmd.revision = value.revision
  }
  if (['create', 'append', 'draft'].includes(action)) cmd.text = text(value.text, 16000)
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
  if (ticket.ended) return ticket.ended.outcome === 'completed' ? 'completed' : 'stopped'
  const assignment = latestAssignment(ticket)
  if (assignment.state === 'pending') return 'pending'
  return assignment.report?.state === 'waiting' ? 'review' : 'running'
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
    return this.#store.db.prepare(`
      SELECT r.body, max(a.seq) AS revision FROM records r JOIN actions a ON a.ticket = r.id
      WHERE r.kind = 'ticket' GROUP BY r.id ORDER BY revision DESC
    `).all().map(row => this.#summary(JSON.parse(row.body), row.revision))
  }

  detail(id) {
    return this.#store.atomic(() => {
      const ticket = this.#store.tickets.get(text(id, 64))
      if (!ticket) throw new InboxError(404, 'missing')
      const history = this.#store.db.prepare('SELECT seq, body, at FROM actions WHERE ticket=? ORDER BY seq').all(id)
        .map(({ seq, body, at }) => {
          const { action, text, target, changes, head, origin } = JSON.parse(body)
          return { seq, action, text, at, ...(origin ? { origin } : {}), ...(target ? { target } : {}), ...(changes ? { changes } : {}), ...(head ? { head } : {}) }
        })
      const last = this.#last(id)
      if (last) delete last.binding
      return { ...this.#summary(ticket, history.at(-1).seq), history, ...(last ? { worker: last } : {}) }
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

  #last(id) {
    return this.#store.db.prepare('SELECT * FROM runs WHERE ticket=? ORDER BY seq DESC LIMIT 1').get(id)
  }

  recordWorker(seq, { session, worktree, base }) {
    this.#store.db.prepare(`UPDATE runs SET session=coalesce(?,session),worktree=coalesce(?,worktree),base=coalesce(?,base)
      WHERE seq=? AND status='active'`).run(session ?? null, worktree ?? null, base ?? null, seq)
  }

  finishWorker(seq, { result, failure, changes, head }) {
    const db = this.#store.db
    return this.#store.atomic(() => {
      const run = db.prepare("SELECT * FROM runs WHERE seq=? AND status='active'").get(seq)
      if (!run) return false
      const at = new Date().toISOString()
      const id = run.ticket
      const cmd = { ticket: id, request: 'worker:' + seq, revision: seq,
        action: failure ? 'failed' : 'draft', text: failure || text(result, 16000) }
      if (!failure && changes) cmd.changes = changes
      if (!failure && head) cmd.head = head
      db.prepare('UPDATE runs SET status=?,finished=? WHERE seq=?').run(failure ? 'failed' : 'completed', at, seq)
      if (!failure && this.detail(id).revision !== seq) {
        cmd.action = 'superseded'
        this.#engine.report(id, { state: 'progress', summary: 'New instructions received during execution' })
      } else if (failure) this.#engine.report(id, { state: 'failed', summary: failure })
      else this.#change(cmd, at)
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
    const current = this.detail(cmd.ticket)
    if (current.revision !== cmd.revision) throw new InboxError(409, 'stale')
    const { id, stage } = current
    const ticket = this.#store.tickets.get(id)
    const assignment = latestAssignment(ticket)
    const engine = this.#engine
    if (stage === 'stopped' || stage === 'completed') throw new InboxError(409, 'closed')
    if (current.worker?.status === 'active' && cmd.action !== 'stop' && !cmd.origin) throw new InboxError(409, 'busy')
    if (cmd.action === 'run' && (stage === 'pending' || stage === 'running')) {
      if (stage === 'pending') engine.assignmentStarted(id, assignment.id)
      engine.report(id, { state: 'progress', summary: 'Worker requested' })
    } else if (cmd.action === 'stop') engine.stopTicket(id, 'Stopped by owner')
    else if (cmd.action === 'claim' && stage === 'pending') engine.assignmentStarted(id, assignment.id)
    else if (cmd.action === 'append') {
      this.#message(cmd, ticket.origin.triggerId, at)
      if (stage === 'review') engine.report(id, { state: 'progress', summary: 'Revision requested' })
    } else if (cmd.action === 'draft' && stage === 'running') {
      engine.inputsDelivered(id, assignment.id, ticket.undelivered)
      engine.inputsRead(id, ticket.undelivered)
      engine.report(id, { state: 'waiting', summary: cmd.text })
    } else if (cmd.action === 'approve' && stage === 'review') {
      engine.report(id, { state: 'ready', summary: assignment.report.summary })
    } else throw new InboxError(409, 'transition')
    return id
  }
}
