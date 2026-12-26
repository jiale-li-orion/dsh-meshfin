/** The core and the local command journal commit together in a profile-specific SQLite file. */
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, chmodSync } from 'node:fs'
import { join } from 'node:path'

export class Store {
  constructor(directory) {
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const path = join(directory, 'inbox.sqlite')
    const db = this.db = new DatabaseSync(path, { timeout: 3000 })
    try {
      chmodSync(path, 0o600)
      this.atomic(() => {
        const { user_version: version } = db.prepare('PRAGMA user_version').get()
        if (version === 0) {
          db.exec(`
            CREATE TABLE records (kind TEXT, id TEXT, body TEXT NOT NULL, PRIMARY KEY(kind,id));
            CREATE TABLE actions (
              seq INTEGER PRIMARY KEY, request TEXT NOT NULL UNIQUE, ticket TEXT NOT NULL,
              body TEXT NOT NULL, at TEXT NOT NULL
            );
            CREATE INDEX ticket_history ON actions(ticket,seq);
            PRAGMA user_version = 1;
          `)
        } else if (version !== 1 && version !== 2) throw new Error('Unsupported Meshfin inbox schema')
        if (version < 2) db.exec(`
          CREATE TABLE runs (
            seq INTEGER PRIMARY KEY REFERENCES actions(seq),
            ticket TEXT NOT NULL, route TEXT NOT NULL, binding TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('active','failed','completed','stopped')),
            session TEXT, base TEXT, worktree TEXT, finished TEXT
          );
          CREATE INDEX ticket_runs ON runs(ticket,seq DESC);
          CREATE UNIQUE INDEX one_worker ON runs(ticket) WHERE status='active';
          PRAGMA user_version = 2;
        `)
      })
      const get = db.prepare('SELECT body FROM records WHERE kind=? AND id=?')
      const put = db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body')
      const all = db.prepare('SELECT body FROM records WHERE kind=? ORDER BY rowid')
      const table = (kind, field = 'id') => ({
        get: id => {
          const row = get.get(kind, id)
          if (row) return JSON.parse(row.body)
        },
        save: value => put.run(kind, value[field], JSON.stringify(value)),
        list: () => {
          const rows = all.all(kind).map(row => JSON.parse(row.body))
          return kind === 'ticket' ? rows.reverse() : rows
        },
      })
      this.triggers = {
        ...table('trigger'),
        disposition: table('disposition').get,
        saveDisposition: (id, value) => put.run('disposition', id, JSON.stringify(value)),
      }
      this.threads = table('thread', 'key')
      this.threads.active = () => this.threads.list().filter(t => t.pending.length || t.evaluating)
      this.tickets = table('ticket')
      this.tickets.open = () => this.tickets.list().filter(t => !t.ended)
      this.tickets.active = () => this.tickets.list().filter(t => t.undelivered.length || ['pending', 'running'].includes(t.assignments.at(-1)?.state))
      this.decisions = table('decision')
      const decisions = db.prepare("SELECT body FROM records WHERE kind='decision' AND json_extract(body,'$.threadKey')=? ORDER BY rowid")
      this.decisions.byThread = thread => decisions.all(thread).map(row => JSON.parse(row.body))
    } catch (error) {
      db.close()
      throw error
    }
  }

  /** A nested Engine command participates in the caller's synchronous transaction. */
  atomic(work) {
    if (this.db.isTransaction) return work()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK')
      throw error
    }
  }

  close() { this.db.close() }
}
