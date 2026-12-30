import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Sqlite from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url))

export interface UnitOfWork {
  runInTransaction(work: () => void): void
}

/** Opens the SQLite database file (or `:memory:`) and applies pending Drizzle migrations. */
export function openDatabase(file: string) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true })
  const connection = new Sqlite(file)
  connection.pragma('journal_mode = WAL')
  const orm = drizzle(connection)
  connection.pragma('foreign_keys = OFF')
  migrate(orm, { migrationsFolder: MIGRATIONS })
  connection.pragma('foreign_keys = ON')
  const unitOfWork: UnitOfWork = {
    runInTransaction(work: () => void): void {
      connection.transaction(work)()
    },
  }
  return {
    connection,
    orm,
    unitOfWork,
  }
}

export type Database = ReturnType<typeof openDatabase>
