import pg from "pg";
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL obligatoire");
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: "-c search_path=platemate_mvp",
  // Allow managed PostgreSQL to establish a cold TLS connection.
  connectionTimeoutMillis: 15000,
});

// pg has already evicted the idle client. The error object contains the client.
pool.on("error", () => {
  console.error(JSON.stringify({ event: "database_idle_error" }));
});

const transientCodes = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "EAI_AGAIN",
  "08001",
  "08003",
  "08006",
  "57P01",
  "57P03",
]);

export function isTransientConnectionError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === "Connection terminated unexpectedly" ||
      ("code" in error &&
        typeof error.code === "string" &&
        transientCodes.has(error.code)))
  );
}

// Only for reads, including the read-only start of a transaction. A second
// full connection timeout would exceed the Vercel function budget.
export async function readWithReconnect<T>(read: () => Promise<T>): Promise<T> {
  const started = performance.now();
  try {
    return await read();
  } catch (error) {
    if (
      !isTransientConnectionError(error) ||
      performance.now() - started >= 2000
    )
      throw error;
    return read();
  }
}
