import { randomUUID } from 'node:crypto'
import { createMiddleware } from 'hono/factory'

export interface RequestLogEntry {
  readonly level: 'info' | 'warn'
  readonly event: 'http_request'
  readonly requestId: string
  readonly method: string
  readonly path: string
  readonly status: number
  readonly durationMs: number
  readonly cache?: string
  readonly errorCode?: string
}

export type RequestLogger = (entry: RequestLogEntry) => void

const defaultLogger: RequestLogger = (entry) => {
  if (entry.level === 'warn') {
    console.warn(JSON.stringify(entry))
  } else {
    console.log(JSON.stringify(entry))
  }
}

/** Structured request/failure logger (never logs raw lyrics or secrets). */
export function createRequestLogging(log: RequestLogger = defaultLogger) {
  return createMiddleware<{ Variables: { errorCode?: string } }>(async (context, next) => {
    const requestId = context.req.header('x-request-id')?.trim() || randomUUID()
    const startedAt = Date.now()
    context.header('x-request-id', requestId)

    await next()

    const status = context.res.status
    const cache = context.res.headers.get('x-cache') ?? undefined
    const errorCode = context.get('errorCode')
    log({
      level: status >= 400 ? 'warn' : 'info',
      event: 'http_request',
      requestId,
      method: context.req.method,
      path: context.req.path,
      status,
      durationMs: Date.now() - startedAt,
      ...(cache ? { cache } : {}),
      ...(errorCode ? { errorCode } : {}),
    })
  })
}
