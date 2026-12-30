import { serve } from '@hono/node-server'
import { readConfig } from './config.ts'
import { createServerAsync } from './server.ts'

const config = readConfig(process.env)
const { app, close } = await createServerAsync(config)

const server = serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  const providerSummary =
    config.providers.length > 0
      ? config.providers.map((provider) => `${provider.name}(${provider.model})`).join(' -> ')
      : 'none (AI_UNAVAILABLE)'
  const authSummary = config.auth != null ? 'google' : 'disabled'
  console.log(
    `Lune backend listening on port ${port} · auth: ${authSummary} · providers: ${providerSummary}`,
  )
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => close()))
}
