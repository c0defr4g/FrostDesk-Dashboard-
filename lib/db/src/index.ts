import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const isReplit = Boolean(process.env.REPLIT_CONNECTORS_HOSTNAME || process.env.REPL_ID);

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isReplit ? undefined : { rejectUnauthorized: false },
});
export const db = drizzle(pool, { schema });

export * from "./schema";
