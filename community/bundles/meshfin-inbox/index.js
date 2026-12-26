/** Owner-only API on the host's authenticated Connection Fetch carrier. */
import { githubRoute, imListener, readSources } from './sources.js'
import { Workers } from './workers.js'
import { Inbox, InboxError } from './inbox.js'
import { isAbsolute } from 'node:path'

export const name = 'meshfin-inbox'
export const inject = ['connection']

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
}

export function apply(ctx, config) {
  if (!config?.directory || !isAbsolute(config.directory)) throw new Error('Meshfin inbox needs an absolute state directory')
  const sources = readSources(config.directory)
  ctx.effect(function* () {
    const inbox = new Inbox(config.directory)
    yield () => inbox.close()
    const workers = new Workers(inbox, config.directory)
    yield () => workers.close()
    let imMounted = false
    if (sources.im.length) {
      ctx.inject(['im'], scope => {
        scope.on('im/message', imListener(sources.im, inbox), { prepend: true })
        imMounted = true
        return () => { imMounted = false }
      })
    }
    if (sources.github.length) {
      ctx.inject(['webServer'], scope => {
        for (const rule of sources.github) {
          scope.effect(() => scope.webServer.register(githubRoute(rule, inbox)), 'Meshfin GitHub intake')
        }
      })
    }
    yield ctx.connection.fetch.register({
      path: '/api/meshfin/inbox',
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (request.headers.get('x-meshfin-inbox') !== '1' ||
          request.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
          request.headers.get('sec-fetch-site') === 'cross-site') return reply({ error: 'denied' }, 403)
        try {
          const body = await request.json()
          if (body?.action === 'targets') return reply(workers.choices())
          if (body?.action === 'capabilities') return reply({ targets: workers.choices(), imMissing: sources.im.length > 0 && !imMounted })
          if (body?.action === 'list') return reply(inbox.list())
          if (body?.action === 'detail') return reply(inbox.detail(body.ticket))
          return reply(inbox.dispatch(body, workers))
        } catch (error) {
          if (error instanceof InboxError) return reply({ error: error.message }, error.status)
          if (error instanceof SyntaxError) return reply({ error: 'invalid' }, 400)
          ctx.logger.error('Inbox storage operation failed', error)
          return reply({ error: 'unavailable' }, 500)
        }
      },
    })
  }, 'meshfin-inbox: authenticated local tickets')
}
