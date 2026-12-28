import postgres from "postgres";
import { readFile, readdir } from "node:fs/promises";
const url = process.env.DATABASE_URL;
if (!url)
  throw new Error(
    "Defina DATABASE_URL. Para ambiente local: pnpm exec tsx --env-file=.env.local scripts/migrate.ts",
  );
const sql = postgres(url, { max: 1 });
try {
  await sql`CREATE TABLE IF NOT EXISTS finora_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
  for (const name of (await readdir("migrations"))
    .filter((n) => n.endsWith(".sql"))
    .sort()) {
    await sql.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(728401)`;
      if (
        (await tx`SELECT name FROM finora_migrations WHERE name=${name}`).length
      )
        return;
      await tx.unsafe(await readFile(`migrations/${name}`, "utf8"));
      await tx`INSERT INTO finora_migrations(name) VALUES(${name})`;
      console.log("Aplicada:", name);
    });
  }
} finally {
  await sql.end();
}
