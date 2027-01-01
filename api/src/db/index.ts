import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

const url = process.env["DATABASE_URL"];
if (!url) {
  throw new Error("DATABASE_URL não definida. Copie .env.example para .env.");
}

// Bancos remotos (Supabase) exigem SSL; o banco local (127.0.0.1/localhost) não usa.
const isLocal = /@(127\.0\.0\.1|localhost)[:/]/.test(url);
const hasSslMode = /[?&]sslmode=/.test(url);

export const pool = new pg.Pool({
  connectionString: url,
  ...(!isLocal && !hasSslMode ? { ssl: { rejectUnauthorized: false } } : {}),
  // Em função serverless cada instância abre poucas conexões; o pooler do Supabase faz o resto.
  max: process.env["AWS_LAMBDA_FUNCTION_NAME"] ? 1 : 10,
});
export const db = drizzle(pool, { schema });
export * from "./schema.js";
