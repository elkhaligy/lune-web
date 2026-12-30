import type { HttpBindings } from '@hono/node-server'
import type { Context } from 'hono'
import { rateLimiter } from 'hono-rate-limiter'
import { ErrorCodes } from '../../services/common/result.ts'

/** Requests per IP per minute across /v1 translation routes. */
export const REQUESTS_PER_ADDRESS = 60

/**
 * Visitor's IP address. Behind Traefik/Dokploy, the proxy appends the client IP
 * as the last item in `x-forwarded-for`. Without a proxy, use socket remoteAddress.
 */
export function addressOf(context: Context): string {
  const forwarded = context.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()
  const connection = (context.env as Partial<HttpBindings> | undefined)?.incoming?.socket
  return forwarded || connection?.remoteAddress || 'unknown'
}

export function createAddressRateLimit(limit = REQUESTS_PER_ADDRESS) {
  return rateLimiter({
    windowMs: 60_000,
    limit,
    keyGenerator: addressOf,
    message: {
      code: ErrorCodes.rateLimited,
      error: 'Too many requests. Try again in a minute.',
    },
  })
}
