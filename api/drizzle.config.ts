import { defineConfig } from "drizzle-kit";

const raw = process.env.DATABASE_URL;
if (!raw) {
  throw new Error("DATABASE_URL não definida. Copie .env.example para .env.");
}

// Bancos remotos (Supabase) exigem SSL; o banco local não usa.
const isLocal = /@(127\.0\.0\.1|localhost)[:/]/.test(raw);
const url = isLocal || /[?&]sslmode=/.test(raw) ? raw : `${raw}${raw.includes("?") ? "&" : "?"}sslmode=no-verify`;

export default defineConfig({
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: { url },
});
