/** Local commands for a human-operated SuperAgent queue. No automatic execution or outbound channels. */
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
  requireInput(['create', 'claim', 'append', 'draft', 'approve', 'stop'].includes(action))
  const request = text(value.request, 128)
  const cmd = { action, request }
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
  version: 'owner-local-v1', paused: false,
  gate: trigger => trigger.source === 'local' && trigger.actor.id === 'owner' && trigger.human
    ? { admissible: true, strength: 'explicit', basis: { via: 'listed', sender: 'owner' } }
    : { admissible: false, reason: 'owner only' },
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
      scope: { scope: trigger => ({ listened: trigger.source === 'local', observed: false }) },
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
          const { action, text } = JSON.parse(body)
          return { seq, action, text, at }
        })
      return { ...this.#summary(ticket, history.at(-1).seq), history }
    })
  }

  /** Accept an explicit owner command. The transport authenticates the owner before dispatch. */
  dispatch(value) {
    const cmd = parse(value)
    const body = JSON.stringify(cmd)
    const store = this.#store
    return store.atomic(() => {
      const prior = store.db.prepare('SELECT ticket,body FROM actions WHERE request=?').get(cmd.request)
      if (prior) {
        if (prior.body !== body) throw new InboxError(409, 'reused')
        return this.detail(prior.ticket)
      }
      const at = new Date().toISOString()
      const id = cmd.action === 'create' ? this.#create(cmd, at) : this.#change(cmd, at)
      store.db.prepare('INSERT INTO actions(request,ticket,body,at) VALUES(?,?,?,?)').run(cmd.request, id, body, at)
      return this.detail(id)
    })
  }

  #message(cmd, thread, at) {
    const result = this.#engine.receive({
      id: cmd.request, threads: [{ source: 'local', id: thread }], at, text: cmd.text,
      human: true, source: 'local', actor: { source: 'local', id: 'owner' }, meta: {},
    })
    if (result !== 'stored') throw new InboxError(409, 'reused')
  }

  #create(cmd, at) {
    this.#message(cmd, cmd.request, at)
    const decision = this.#engine.decide(cmd.request, {
      kind: 'accept', title: cmd.title, scope: cmd.project, reason: 'Explicit owner request',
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
    if (cmd.action === 'stop') engine.stopTicket(id, 'Stopped by owner')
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
