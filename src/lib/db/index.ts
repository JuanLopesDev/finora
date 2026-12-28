import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
let connection: ReturnType<typeof postgres> | undefined;
export function database() {
  if (!process.env.DATABASE_URL)
    throw new Error("Banco não configurado. Defina DATABASE_URL no servidor.");
  connection ??= postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return drizzle(connection);
}
export async function closeDatabase() {
  if (connection) {
    await connection.end();
    connection = undefined;
  }
}
