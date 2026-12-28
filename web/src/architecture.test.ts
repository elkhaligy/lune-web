import { describe, expect, it } from 'vitest'

type Layer = {
  /** Its files, as the start of their path. `*` stands for one folder. */
  folders: string[]
  /** The other layers it may import. */
  mayUse: string[]
  /** The packages it wraps. `*` for any. */
  packages: string[]
}

/** The layers of the app, from the top, as ARCHITECTURE.md describes them. */
const LAYERS: Record<string, Layer> = {
  app: {
    folders: ['App.tsx', 'main.tsx', 'startBlocs.ts'],
    mayUse: ['screens', 'components', 'blocs'],
    packages: ['react', 'react-dom', 'zustand'],
  },
  screens: {
    folders: ['screens'],
    mayUse: ['components', 'blocs', 'models', 'theme'],
    packages: ['react', 'zustand', 'lucide-react'],
  },
  components: {
    folders: ['components', 'screens/*/components'],
    mayUse: ['models', 'theme'],
    packages: ['*'],
  },
  blocs: {
    folders: ['blocs'],
    mayUse: ['services', 'repositories', 'devices', 'models'],
    packages: ['zustand'],
  },
  services: {
    folders: ['services'],
    mayUse: ['repositories', 'models'],
    packages: [],
  },
  repositories: {
    folders: ['repositories'],
    mayUse: ['sources', 'models'],
    packages: [],
  },
  sources: {
    folders: ['api', 'storage', 'content'],
    mayUse: ['models'],
    packages: [],
  },
  devices: {
    folders: ['devices'],
    mayUse: ['models'],
    packages: [],
  },
  models: {
    folders: ['models'],
    mayUse: [],
    packages: [],
  },
  theme: {
    folders: ['theme'],
    mayUse: [],
    packages: [],
  },
}

/** Packages that no component may use: a bloc belongs to a screen. */
const NOT_FOR_COMPONENTS = ['zustand']

/** Every source file of the app, with its text. Tests are left out. */
const SOURCES = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('/src/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  )
    .filter(([path]) => !/\/tests\/|\.test\.tsx?$/.test(path))
    .map(([path, text]) => [path.replace('/src/', ''), text]),
)
const FILES = Object.keys(SOURCES)

function layerOf(path: string): string | undefined {
  const matches = Object.entries(LAYERS).flatMap(([layer, { folders }]) =>
    folders
      .filter((folder) => new RegExp(`^${folder.replace('*', '[^/]+')}(/|$)`).test(path))
      .map((folder) => ({ layer, depth: folder.split('/').length })),
  )
  return matches.sort((first, second) => second.depth - first.depth)[0]?.layer
}

function fromFile(file: string, target: string): string {
  const parts = file.split('/').slice(0, -1)
  for (const part of target.split('/')) {
    if (part === '..') parts.pop()
    else if (part !== '.') parts.push(part)
  }
  return parts.join('/')
}

const importsOf = (file: string): string[] =>
  [...SOURCES[file].matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1])

const packageOf = (target: string): string =>
  target.split('/').slice(0, target.startsWith('@') ? 2 : 1).join('/')

const resolve = (path: string): string | undefined =>
  FILES.find((file) => [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].includes(file))

function problemWith(file: string, target: string): string | undefined {
  const from = layerOf(file)!
  const isOurs = target.startsWith('@/') || target.startsWith('.')
  if (!isOurs) {
    const name = packageOf(target)
    const { packages } = LAYERS[from]
    const isAllowed = packages.includes('*')
      ? !NOT_FOR_COMPONENTS.includes(name)
      : packages.includes(name)
    return isAllowed ? undefined : `${file} (${from}) imports the package ${name}`
  }
  const resolved = resolve(target.startsWith('@/') ? target.slice(2) : fromFile(file, target))
  if (!resolved) return undefined
  const to = layerOf(resolved)!
  if (to === 'repositories' && from !== to && !/Repository\.ts$/.test(resolved)) {
    return `${file} (${from}) imports ${resolved}, which is private to the repositories`
  }
  if (to === from || LAYERS[from].mayUse.includes(to)) return undefined
  return `${file} (${from}) imports ${resolved} (${to})`
}

describe('layers', () => {
  it('puts every file in a layer', () => {
    expect(FILES.filter((file) => !layerOf(file))).toEqual([])
  })

  it('only uses the layers and packages each layer is allowed', () => {
    const problems = FILES.flatMap((file) =>
      importsOf(file).flatMap((target) => problemWith(file, target) ?? []),
    )
    expect(problems).toEqual([])
  })

  it('makes each bloc one file', () => {
    const blocs = FILES.filter((file) => layerOf(file) === 'blocs')
    expect(blocs.filter((file) => !/^blocs\/\w+Bloc\.ts$/.test(file))).toEqual([])
  })

  it('keeps blocs from communicating', () => {
    const problems = FILES.filter((file) => {
      const layer = layerOf(file)!
      if (
        layer === 'blocs' &&
        importsOf(file).some((target) => /(^@|\.)\/(blocs\/)?\w+Bloc$/.test(target))
      ) {
        return true
      }
      if (layer === 'repositories') {
        return /export (const|function) (on|subscribe)[A-Z]/.test(SOURCES[file])
      }
      return ['app', 'screens', 'blocs'].includes(layer) && /\.subscribe\(/.test(SOURCES[file])
    })
    expect(problems).toEqual([])
  })
})
