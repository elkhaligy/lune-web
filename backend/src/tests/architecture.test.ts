import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Jeraan-grade architecture tests for Lune Backend:
 * - Strict one-way dependencies: api -> services -> repositories
 * - No service imports another service
 * - Package boundaries (only repositories/db touches SQLite, only translationModelRepository touches OpenAI)
 * - Boundary naming conventions (*Service.ts, *Repository.ts, *Request, *Response, *Input, *Output, *Row)
 * - Services return Result<T> instead of throwing expected errors
 */
const ALLOWED_LAYERS: Record<string, readonly string[]> = {
  'main.ts': ['config.ts', 'server.ts', '@hono/node-server'],
  'server.ts': ['api', 'config.ts', 'repositories', 'services'],
  'config.ts': ['repositories', 'services', 'zod'],
  api: ['services', 'hono', 'hono-rate-limiter', '@hono/node-server', 'zod'],
  services: ['repositories', 'zod'],
  repositories: ['drizzle-orm', 'better-sqlite3', 'openai', 'better-auth'],
}

const SOURCE = path.resolve(import.meta.dirname, '..')
const files = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
  .map((file) => file.replaceAll(path.sep, '/'))
  .filter((file) => file.endsWith('.ts') && !file.startsWith('tests/'))

const layerOf = (file: string) => file.split('/')[0]

function importsOf(file: string): string[] {
  const text = readFileSync(path.join(SOURCE, file), 'utf8')
  return [...text.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1])
}

function exportedTypeNamesOf(file: string): string[] {
  const text = readFileSync(path.join(SOURCE, file), 'utf8')
  return [...text.matchAll(/export\s+(?:interface|type)\s+(\w+)/g)].map((match) => match[1])
}

describe('Jeraan-grade backend architecture', () => {
  it('enforces one-way layer and package dependencies', () => {
    const violations: string[] = []

    for (const file of files) {
      const layer = layerOf(file)
      expect(ALLOWED_LAYERS[layer], `${file} is in an unknown layer`).toBeDefined()

      for (const target of importsOf(file)) {
        if (target.startsWith('node:')) continue
        const resolved = target.startsWith('.')
          ? path.posix.join(path.posix.dirname(file), target)
          : target.split('/').slice(0, target.startsWith('@') ? 2 : 1).join('/')
        const targetLayer = target.startsWith('.') ? layerOf(resolved) : resolved

        if (targetLayer !== layer && !ALLOWED_LAYERS[layer]?.includes(targetLayer)) {
          violations.push(`${file} (${layer}) must not import ${target} (${targetLayer})`)
        }
        if (resolved === 'better-sqlite3' && !file.startsWith('repositories/db/')) {
          violations.push(`${file} must not import better-sqlite3 outside repositories/db/`)
        }
        if (resolved === 'openai' && file !== 'repositories/translationModelRepository.ts') {
          violations.push(`${file} must not import openai outside translationModelRepository.ts`)
        }
        if (resolved === 'better-auth' && file !== 'repositories/authRepository.ts') {
          violations.push(`${file} must not import better-auth outside authRepository.ts`)
        }
      }
    }

    expect(violations).toEqual([])
  })

  it('prevents services from importing other services', () => {
    const serviceFiles = files.filter((file) => /^services\/[^/]+Service\.ts$/.test(file))
    const violations: string[] = []

    for (const file of serviceFiles) {
      for (const target of importsOf(file)) {
        if (target.endsWith('Service.ts')) {
          violations.push(`${file} must not import sibling service ${target}`)
        }
      }
    }

    expect(serviceFiles.length).toBeGreaterThan(0)
    expect(violations).toEqual([])
  })

  it('enforces boundary file and type naming conventions', () => {
    const violations: string[] = []

    for (const file of files) {
      if (/^services\/[^/]+\.ts$/.test(file) && !file.endsWith('Service.ts')) {
        violations.push(`${file} must end with Service.ts (or move to services/common|inputs|outputs|prompts/)`)
      }
      if (/^repositories\/[^/]+\.ts$/.test(file) && !file.endsWith('Repository.ts')) {
        violations.push(`${file} must end with Repository.ts (or move to repositories/db|rows/)`)
      }
      if (file.startsWith('api/requests/')) {
        for (const name of exportedTypeNamesOf(file)) {
          if (!name.endsWith('Request')) violations.push(`${file}: type ${name} must end with Request`)
        }
      }
      if (file.startsWith('api/responses/')) {
        for (const name of exportedTypeNamesOf(file)) {
          if (!name.endsWith('Response')) violations.push(`${file}: type ${name} must end with Response`)
        }
      }
      if (file.startsWith('services/inputs/')) {
        for (const name of exportedTypeNamesOf(file)) {
          if (!name.endsWith('Input')) violations.push(`${file}: type ${name} must end with Input`)
        }
      }
      if (file.startsWith('services/outputs/')) {
        for (const name of exportedTypeNamesOf(file)) {
          if (!name.endsWith('Output')) violations.push(`${file}: type ${name} must end with Output`)
        }
      }
      if (file.startsWith('repositories/rows/')) {
        for (const name of exportedTypeNamesOf(file)) {
          if (!name.endsWith('Row') && !name.endsWith('Config')) {
            violations.push(`${file}: type ${name} must end with Row or Config`)
          }
        }
      }
    }

    expect(violations).toEqual([])
  })

  it('keeps services returning Result<T> instead of throwing', () => {
    const serviceFiles = files.filter((file) => file.startsWith('services/'))
    const violations: string[] = []

    for (const file of serviceFiles) {
      const text = readFileSync(path.join(SOURCE, file), 'utf8')
      if (/\bthrow\b/.test(text)) {
        violations.push(`${file} throws instead of returning err(...) in Result<T>`)
      }
    }

    expect(violations).toEqual([])
  })
})
