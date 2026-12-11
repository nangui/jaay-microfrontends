// Migrations run as the database owner (DATABASE_URL_UNPOOLED); the API uses DATABASE_URL_APP.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? '' },
});
