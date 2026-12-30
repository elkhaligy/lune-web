import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/repositories/db/schema.ts',
  out: './drizzle',
})
